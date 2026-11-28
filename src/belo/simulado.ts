import { MAX_MONTO_TRANSACCION_COP } from "@/dominio/reglas";
import { verificacionActiva } from "@/verificacion/interruptor";
import { calcularConversion, resolverSpread } from "./calculo";
import {
  ErrorBelo,
  type BeloGateway,
  type FuenteTasa,
  type PagoBelo,
  type ResultadoPago,
  type Swap,
} from "./gateway";

/**
 * Vigencia de la cotización: 40 s como Belo (`belo-key-findings.md` §4); 180 s
 * con la verificación simulada encendida, porque Pagar pasa por abrir el enlace
 * y confirmar en la página (decisión del usuario, 28-nov). Se lee en cada
 * cotización, nunca al cargar el módulo.
 */
export function vigenciaCotizacionMs(): number {
  return verificacionActiva() ? 180_000 : 40_000;
}

export interface DepositoBelo {
  id: string;
  metodo: "ACH";
  montoMicro: number;
  descripcion: string;
  creadoEn: string;
}

/** Huella de la petición: misma clave con otra huella es un error, no un reintento. */
export interface HuellaPago {
  swapId: string;
  comercioLlave: string;
  qrTrxid: string | null;
  montoCop: number;
}

export interface ResultadoGuardado {
  huella: HuellaPago;
  resultado: ResultadoPago;
}

export type PagoGuardado = PagoBelo & { llaveId: string };

/** Operaciones dentro de una transacción atómica del almacén. */
export interface TxBelo {
  obtenerSaldo(duenoId: string): Promise<number>;
  fijarSaldo(duenoId: string, montoMicro: number): Promise<void>;
  listarDepositos(duenoId: string): Promise<DepositoBelo[]>;
  guardarSwap(swap: Swap): Promise<void>;
  obtenerSwap(id: string): Promise<Swap | null>;
  buscarPagoPorQr(llaveId: string, qrTrxid: string): Promise<PagoGuardado | null>;
  guardarPago(pago: PagoGuardado): Promise<void>;
  /** Resultado guardado bajo (duenoId, clave). La unicidad es por dueño: S-106 usa unique(dueno_id, clave_idempotencia). */
  obtenerResultado(duenoId: string, claveIdempotencia: string): Promise<ResultadoGuardado | null>;
  guardarResultado(
    duenoId: string,
    claveIdempotencia: string,
    huella: HuellaPago,
    resultado: ResultadoPago,
  ): Promise<void>;
}

/** Contrato del almacén. S-106 lo implementa sobre Supabase. */
export interface AlmacenBelo {
  transaccion<T>(fn: (tx: TxBelo) => Promise<T>): Promise<T>;
}

export interface OpcionesBeloSimulado {
  almacen: AlmacenBelo;
  fuenteTasa: FuenteTasa;
  /** Por defecto, de BELO_SPREAD_ILUSTRATIVO (0 a 0,05) o 0,01. */
  spread?: number;
  ahora?: () => Date;
  generarId?: () => string;
}

export function crearBeloSimulado(opc: OpcionesBeloSimulado): BeloGateway {
  const ahora = opc.ahora ?? (() => new Date());
  const generarId = opc.generarId ?? (() => crypto.randomUUID());
  const r = resolverSpread(opc.spread ?? process.env.BELO_SPREAD_ILUSTRATIVO);
  const spread = r.spread;
  if (r.nota) console.warn(`[belo] ${r.nota}`);
  const { almacen, fuenteTasa } = opc;

  return {
    saldos: {
      async obtener(duenoId) {
        const monto = await almacen.transaccion((tx) => tx.obtenerSaldo(duenoId));
        return [{ moneda: "USDC", montoMicro: monto }];
      },
    },
    depositos: {
      listar: (duenoId) => almacen.transaccion((tx) => tx.listarDepositos(duenoId)),
    },
    swaps: {
      async cotizar({ duenoId, llaveId, montoCop }) {
        if (!Number.isSafeInteger(montoCop) || montoCop <= 0 || montoCop > MAX_MONTO_TRANSACCION_COP) {
          throw new ErrorBelo("MONTO_INVALIDO", "El monto debe ser un entero de pesos mayor que cero.");
        }
        const { copPorUsd, fuente } = await fuenteTasa.obtener();
        const conv = calcularConversion(montoCop, copPorUsd, spread);
        return almacen.transaccion(async (tx) => {
          const saldo = await tx.obtenerSaldo(duenoId);
          if (saldo < conv.usdcMicro) {
            throw new ErrorBelo("SALDO_INSUFICIENTE", "El saldo en USDC no alcanza para este pago.");
          }
          const creado = ahora();
          const swap: Swap = {
            id: generarId(),
            duenoId,
            llaveId,
            montoCop,
            usdcMicro: conv.usdcMicro,
            tasaReferencia: copPorUsd,
            tasaAplicada: conv.tasaAplicada,
            spread,
            fuenteTasa: fuente,
            creadoEn: creado.toISOString(),
            venceEn: new Date(creado.getTime() + vigenciaCotizacionMs()).toISOString(),
            estado: "cotizado",
          };
          await tx.guardarSwap(swap);
          return swap;
        });
      },
    },
    pagos: {
      ejecutar(p) {
        return almacen.transaccion(async (tx) => {
          // La propiedad del swap se comprueba antes de devolver cualquier resultado previo.
          const swap = await tx.obtenerSwap(p.swapId);
          if (!swap || swap.duenoId !== p.duenoId || swap.llaveId !== p.llaveId) {
            throw new ErrorBelo("COTIZACION_INEXISTENTE", "La cotización no existe.");
          }
          const huella: HuellaPago = {
            swapId: swap.id,
            comercioLlave: p.comercioLlave,
            qrTrxid: p.qrTrxid,
            montoCop: swap.montoCop,
          };
          const previo = await tx.obtenerResultado(p.duenoId, p.claveIdempotencia);
          if (previo) {
            const h = previo.huella;
            if (
              h.swapId !== huella.swapId ||
              h.comercioLlave !== huella.comercioLlave ||
              h.qrTrxid !== huella.qrTrxid ||
              h.montoCop !== huella.montoCop
            ) {
              throw new ErrorBelo(
                "CLAVE_REUTILIZADA",
                "Esa clave de idempotencia ya se usó con otra petición.",
              );
            }
            return { ...previo.resultado, repetido: true };
          }
          if (swap.estado === "usado") {
            throw new ErrorBelo("COTIZACION_USADA", "La cotización ya se usó.");
          }
          if (ahora().getTime() > new Date(swap.venceEn).getTime()) {
            throw new ErrorBelo("COTIZACION_VENCIDA", "La cotización venció; pide una nueva.");
          }
          if (p.qrTrxid !== null && (await tx.buscarPagoPorQr(p.llaveId, p.qrTrxid))) {
            throw new ErrorBelo("QR_YA_PAGADO", "Este QR ya fue pagado.");
          }
          const saldo = await tx.obtenerSaldo(p.duenoId);
          if (saldo < swap.usdcMicro) {
            throw new ErrorBelo("SALDO_INSUFICIENTE", "El saldo en USDC no alcanza para este pago.");
          }

          const { costoConversionCop } = calcularConversion(
            swap.montoCop,
            swap.tasaReferencia,
            swap.spread,
          );
          const pago: PagoBelo = {
            id: generarId(),
            intentoId: p.intentoId,
            swapId: swap.id,
            comercioLlave: p.comercioLlave,
            montoCop: swap.montoCop,
            qrTrxid: p.qrTrxid,
            creadoEn: ahora().toISOString(),
          };
          const resultado: ResultadoPago = {
            pago,
            usdcMicro: swap.usdcMicro,
            tasaAplicada: swap.tasaAplicada,
            costoConversionCop,
            repetido: false,
          };
          await tx.fijarSaldo(p.duenoId, saldo - swap.usdcMicro);
          await tx.guardarSwap({ ...swap, estado: "usado" });
          await tx.guardarPago({ ...pago, llaveId: p.llaveId });
          await tx.guardarResultado(p.duenoId, p.claveIdempotencia, huella, resultado);
          return resultado;
        });
      },
    },
  };
}
