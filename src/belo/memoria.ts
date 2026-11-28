import type { Swap } from "./gateway";
import type {
  AlmacenBelo,
  DepositoBelo,
  PagoGuardado,
  ResultadoGuardado,
  TxBelo,
} from "./simulado";

export interface SemillaMemoria {
  /** Saldo USDC en micro-unidades por dueño. */
  saldos?: Record<string, number>;
  /** Depósitos ACH por dueño. */
  depositos?: Record<string, DepositoBelo[]>;
}

/** Almacén en memoria. Cada `transaccion` se serializa: es atómica respecto a las demás. */
export function crearAlmacenMemoria(semilla: SemillaMemoria = {}): AlmacenBelo {
  const saldos = new Map<string, number>(Object.entries(semilla.saldos ?? {}));
  const depositos = new Map<string, DepositoBelo[]>(
    Object.entries(semilla.depositos ?? {}).map(([k, v]) => [k, v.map((d) => ({ ...d }))]),
  );
  const swaps = new Map<string, Swap>();
  const pagos: PagoGuardado[] = [];
  const resultados = new Map<string, ResultadoGuardado>();
  const llave = (duenoId: string, clave: string) => JSON.stringify([duenoId, clave]);

  const tx: TxBelo = {
    async obtenerSaldo(duenoId) {
      return saldos.get(duenoId) ?? 0;
    },
    async fijarSaldo(duenoId, montoMicro) {
      saldos.set(duenoId, montoMicro);
    },
    async listarDepositos(duenoId) {
      return (depositos.get(duenoId) ?? []).map((d) => ({ ...d }));
    },
    async guardarSwap(swap) {
      swaps.set(swap.id, { ...swap });
    },
    async obtenerSwap(id) {
      const s = swaps.get(id);
      return s ? { ...s } : null;
    },
    async buscarPagoPorQr(llaveId, qrTrxid) {
      const p = pagos.find((x) => x.llaveId === llaveId && x.qrTrxid === qrTrxid);
      return p ? { ...p } : null;
    },
    async guardarPago(pago) {
      pagos.push({ ...pago });
    },
    async obtenerResultado(duenoId, clave) {
      const r = resultados.get(llave(duenoId, clave));
      return r
        ? { huella: { ...r.huella }, resultado: { ...r.resultado, pago: { ...r.resultado.pago } } }
        : null;
    },
    async guardarResultado(duenoId, clave, huella, resultado) {
      resultados.set(llave(duenoId, clave), {
        huella: { ...huella },
        resultado: { ...resultado, pago: { ...resultado.pago } },
      });
    },
  };

  let cola: Promise<unknown> = Promise.resolve();
  return {
    transaccion<T>(fn: (t: TxBelo) => Promise<T>): Promise<T> {
      const siguiente = cola.then(() => fn(tx));
      cola = siguiente.catch(() => undefined);
      return siguiente;
    },
  };
}
