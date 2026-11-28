export interface FuenteTasa {
  obtener(): Promise<{ copPorUsd: number; fuente: string }>;
}

export interface Swap {
  id: string;
  duenoId: string;
  llaveId: string;
  montoCop: number;
  usdcMicro: number;
  tasaReferencia: number;
  tasaAplicada: number;
  spread: number;
  fuenteTasa: string;
  creadoEn: string;
  venceEn: string;
  estado: "cotizado" | "usado";
}

export interface PagoBelo {
  id: string;
  intentoId: string;
  swapId: string;
  comercioLlave: string;
  montoCop: number;
  qrTrxid: string | null;
  creadoEn: string;
}

export interface ResultadoPago {
  pago: PagoBelo;
  usdcMicro: number;
  tasaAplicada: number;
  costoConversionCop: number;
  /** true = la clave de idempotencia ya existía y se devolvió el resultado guardado. */
  repetido: boolean;
}

export interface BeloGateway {
  saldos: {
    obtener(duenoId: string): Promise<{ moneda: "USDC"; montoMicro: number }[]>;
  };
  depositos: {
    listar(duenoId: string): Promise<
      {
        id: string;
        metodo: "ACH";
        montoMicro: number;
        descripcion: string;
        creadoEn: string;
      }[]
    >;
  };
  swaps: {
    cotizar(p: { duenoId: string; llaveId: string; montoCop: number }): Promise<Swap>;
  };
  pagos: {
    ejecutar(p: {
      duenoId: string;
      llaveId: string;
      intentoId: string;
      swapId: string;
      comercioLlave: string;
      qrTrxid: string | null;
      claveIdempotencia: string;
    }): Promise<ResultadoPago>;
  };
}

export class ErrorBelo extends Error {
  constructor(
    public codigo:
      | "COTIZACION_VENCIDA"
      | "COTIZACION_USADA"
      | "COTIZACION_INEXISTENTE"
      | "SALDO_INSUFICIENTE"
      | "MONTO_INVALIDO"
      | "QR_YA_PAGADO"
      // CLAVE_REUTILIZADA: añadido por la corrección de seguridad M2 (cambio de contrato autorizado).
      | "CLAVE_REUTILIZADA",
    mensaje: string,
  ) {
    super(mensaje);
    this.name = "ErrorBelo";
  }
}
