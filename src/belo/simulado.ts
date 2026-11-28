import { calcularConversion, resolverSpread } from "./calculo";
import {
  ErrorBelo,
  type BeloGateway,
  type FuenteTasa,
  type PagoBelo,
  type ResultadoPago,
  type Swap,
} from "./gateway";

export const VIGENCIA_COTIZACION_MS = 40_000;

export interface DepositoBelo {
  id: string;
  metodo: "ACH";
  montoMicro: number;
  descripcion: string;
  creadoEn: string;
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
  obtenerResultado(claveIdempotencia: string): Promise<ResultadoPago | null>;
  guardarResultado(claveIdempotencia: string, resultado: ResultadoPago): Promise<void>;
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
        if (!Number.isSafeInteger(montoCop) || montoCop <= 0) {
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
            venceEn: new Date(creado.getTime() + VIGENCIA_COTIZACION_MS).toISOString(),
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
          const previo = await tx.obtenerResultado(p.claveIdempotencia);
          if (previo) return { ...previo, repetido: true };

          const swap = await tx.obtenerSwap(p.swapId);
          if (!swap || swap.duenoId !== p.duenoId || swap.llaveId !== p.llaveId) {
            throw new ErrorBelo("COTIZACION_INEXISTENTE", "La cotización no existe.");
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
          await tx.guardarResultado(p.claveIdempotencia, resultado);
          return resultado;
        });
      },
    },
  };
}
