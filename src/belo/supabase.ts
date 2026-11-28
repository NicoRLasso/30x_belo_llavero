/**
 * Belo simulado sobre Supabase (S-106).
 *
 * - `crearAlmacenSupabase(cliente)` implementa `AlmacenBelo` (S-105) para
 *   saldos, depósitos y swaps. Supabase-js no ofrece transacciones, así que
 *   `transaccion` NO es atómica: por eso las operaciones que mueven dinero
 *   (`fijarSaldo`, `guardarPago`, `guardarResultado`) lanzan aquí. El único
 *   camino para pagar es `ejecutarPagoAtomico`, que llama a la función SQL
 *   `belo_ejecutar_pago` (una sola transacción con `for update`).
 * - Los errores de la función SQL (`raise ... message = '<CODIGO>'`) se
 *   traducen a `ErrorBelo` (contrato de S-105) o a `ErrorPago` (nuevo).
 *
 * Solo servidor: el cliente es el de la llave secreta (service_role).
 */
import "server-only";
import { z } from "zod";
import type { ClienteAdmin } from "@/datos/admin";
import { ErrorBelo, type BeloGateway, type PagoBelo, type ResultadoPago, type Swap } from "./gateway";
import type { AlmacenBelo, DepositoBelo, PagoGuardado, TxBelo } from "./simulado";

export type ClienteBelo = Pick<ClienteAdmin, "from" | "rpc">;

export type CodigoErrorPago =
  | "LLAVE_NO_ACTIVA"
  | "INTENTO_INVALIDO"
  | "PERMISO_INVALIDO"
  | "COTIZACION_INVALIDA"
  | "SUPERA_TOPE"
  | "SUPERA_CUPO";

/** Rechazo de la segunda barrera (la base) que no pertenece al contrato de Belo. */
export class ErrorPago extends Error {
  constructor(
    public codigo: CodigoErrorPago,
    mensaje: string,
  ) {
    super(mensaje);
    this.name = "ErrorPago";
  }
}

/** Fallo de la base o de datos inesperados. El mensaje nunca lleva detalles internos. */
export class ErrorAlmacenBelo extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = "ErrorAlmacenBelo";
  }
}

type CodigoErrorBelo = ErrorBelo["codigo"];

const MENSAJES_BELO: Record<CodigoErrorBelo, string> = {
  COTIZACION_VENCIDA: "La cotización venció; pide una nueva.",
  COTIZACION_USADA: "La cotización ya se usó.",
  COTIZACION_INEXISTENTE: "La cotización no existe.",
  SALDO_INSUFICIENTE: "El saldo en USDC no alcanza para este pago.",
  MONTO_INVALIDO: "El monto debe ser un entero de pesos mayor que cero.",
  QR_YA_PAGADO: "Este QR ya fue pagado.",
  CLAVE_REUTILIZADA: "Esa clave de idempotencia ya se usó con otra petición.",
};

const MENSAJES_PAGO: Record<CodigoErrorPago, string> = {
  LLAVE_NO_ACTIVA: "La llave no está activa.",
  INTENTO_INVALIDO: "Ese intento de pago ya no se puede pagar.",
  PERMISO_INVALIDO: "La excepción no está aprobada para este pago.",
  COTIZACION_INVALIDA: "La cotización no corresponde a este pago.",
  SUPERA_TOPE: "El pago supera el tope por pago de la llave.",
  SUPERA_CUPO: "El pago supera el cupo del periodo.",
};

const esCodigoBelo = (c: string): c is CodigoErrorBelo => Object.hasOwn(MENSAJES_BELO, c);
const esCodigoPago = (c: string): c is CodigoErrorPago => Object.hasOwn(MENSAJES_PAGO, c);

export interface ErrorPostgrest {
  code?: string | null;
  message?: string | null;
}

type Log = (mensaje: string) => void;
const logServidor: Log = (m) => console.error(m);

/**
 * Traduce un error de PostgREST de `belo_ejecutar_pago` a `ErrorBelo`,
 * `ErrorPago` o `ErrorAlmacenBelo`. Solo los errores P0001 con un código
 * conocido se traducen; el resto se registra (solo el código) y se oculta.
 */
export function traducirErrorPago(error: ErrorPostgrest, log: Log = logServidor): Error {
  const codigo = (error.message ?? "").trim();
  if (error.code === "P0001") {
    if (esCodigoBelo(codigo)) return new ErrorBelo(codigo, MENSAJES_BELO[codigo]);
    if (esCodigoPago(codigo)) return new ErrorPago(codigo, MENSAJES_PAGO[codigo]);
  }
  log(`[belo] belo_ejecutar_pago falló con un error no traducido: ${error.code ?? "sin código"}`);
  return new ErrorAlmacenBelo("No se pudo ejecutar el pago. Intenta de nuevo.");
}

// ---------------------------------------------------------------------------
// Validación de filas (PostgREST puede devolver bigint/numeric como texto)
// ---------------------------------------------------------------------------

const Uuid = z.uuid();
const Entero = z
  .union([z.number(), z.string().regex(/^-?\d+$/)])
  .transform(Number)
  .pipe(z.number().int().min(Number.MIN_SAFE_INTEGER).max(Number.MAX_SAFE_INTEGER));
const Decimal = z
  .union([z.number(), z.string().regex(/^-?\d+(\.\d+)?$/)])
  .transform(Number)
  .pipe(z.number().finite());
const Fecha = z.string().min(1);

const FilaSwap = z.object({
  id: Uuid,
  dueno_id: Uuid,
  llave_id: Uuid,
  monto_cop: Entero,
  usdc_micro: Entero,
  tasa_referencia: Decimal,
  tasa_aplicada: Decimal,
  spread: Decimal,
  fuente_tasa: z.string(),
  creado_en: Fecha,
  vence_en: Fecha,
  estado: z.enum(["cotizado", "usado"]),
});

const FilaPago = z.object({
  id: Uuid,
  dueno_id: Uuid,
  llave_id: Uuid,
  intento_id: Uuid,
  swap_id: Uuid,
  comercio_llave: z.string(),
  monto_cop: Entero,
  qr_trxid: z.string().nullable(),
  creado_en: Fecha,
});

const FilaDeposito = z.object({
  id: Uuid,
  metodo: z.literal("ACH"),
  monto_micro: Entero,
  descripcion: z.string(),
  creado_en: Fecha,
});

/** Lo que devuelve `belo_ejecutar_pago`: el movimiento, el pago y `repetido`. */
const RespuestaPago = z.object({
  id: Uuid,
  dueno_id: Uuid,
  llave_id: Uuid,
  intento_id: Uuid,
  monto_cop: Entero,
  usdc_micro: Entero,
  tasa_aplicada: Decimal,
  costo_conversion_cop: Entero,
  comercio_nombre: z.string(),
  comercio_ciudad: z.string(),
  categoria: z.string(),
  comercio_nuevo: z.boolean(),
  excepcion_id: Uuid.nullable(),
  creado_en: Fecha,
  repetido: z.boolean(),
  pago: FilaPago,
});

const aSwap = (f: z.infer<typeof FilaSwap>): Swap => ({
  id: f.id,
  duenoId: f.dueno_id,
  llaveId: f.llave_id,
  montoCop: f.monto_cop,
  usdcMicro: f.usdc_micro,
  tasaReferencia: f.tasa_referencia,
  tasaAplicada: f.tasa_aplicada,
  spread: f.spread,
  fuenteTasa: f.fuente_tasa,
  creadoEn: f.creado_en,
  venceEn: f.vence_en,
  estado: f.estado,
});

const aPago = (f: z.infer<typeof FilaPago>): PagoBelo => ({
  id: f.id,
  intentoId: f.intento_id,
  swapId: f.swap_id,
  comercioLlave: f.comercio_llave,
  montoCop: f.monto_cop,
  qrTrxid: f.qr_trxid,
  creadoEn: f.creado_en,
});

function leer<T>(esquema: z.ZodType<T>, dato: unknown, que: string, log: Log): T {
  const r = esquema.safeParse(dato);
  if (!r.success) {
    const campos = [...new Set(r.error.issues.map((i) => i.path.join(".") || "(raíz)"))].join(", ");
    log(`[belo] fila inválida de ${que}: ${campos}`);
    throw new ErrorAlmacenBelo("Datos de Belo inválidos en la base.");
  }
  return r.data;
}

function fallo(que: string, error: ErrorPostgrest, log: Log): never {
  log(`[belo] error de base al ${que}: ${error.code ?? "sin código"}`);
  throw new ErrorAlmacenBelo("No se pudo leer o guardar en la base.");
}

async function soloPagoAtomico(): Promise<never> {
  throw new ErrorAlmacenBelo(
    "En Supabase los pagos solo se ejecutan con ejecutarPagoAtomico (belo_ejecutar_pago).",
  );
}

// ---------------------------------------------------------------------------
// Almacén
// ---------------------------------------------------------------------------

export function crearAlmacenSupabase(cliente: ClienteBelo, log: Log = logServidor): AlmacenBelo {
  const tx: TxBelo = {
    async obtenerSaldo(duenoId) {
      const { data, error } = await cliente
        .from("belo_saldos")
        .select("monto_micro")
        .eq("dueno_id", duenoId)
        .eq("moneda", "USDC")
        .maybeSingle();
      if (error) fallo("leer el saldo", error, log);
      if (!data) return 0;
      return leer(z.object({ monto_micro: Entero }), data, "belo_saldos", log).monto_micro;
    },
    fijarSaldo: soloPagoAtomico,
    async listarDepositos(duenoId): Promise<DepositoBelo[]> {
      const { data, error } = await cliente
        .from("belo_depositos")
        .select("id, metodo, monto_micro, descripcion, creado_en")
        .eq("dueno_id", duenoId)
        .order("creado_en", { ascending: true });
      if (error) fallo("listar depósitos", error, log);
      return leer(z.array(FilaDeposito), data ?? [], "belo_depositos", log).map((d) => ({
        id: d.id,
        metodo: d.metodo,
        montoMicro: d.monto_micro,
        descripcion: d.descripcion,
        creadoEn: d.creado_en,
      }));
    },
    async guardarSwap(swap) {
      // Solo altas de cotizaciones nuevas: marcar "usado" es cosa de la función SQL.
      if (swap.estado !== "cotizado") return soloPagoAtomico();
      const { error } = await cliente.from("belo_swaps").insert({
        id: swap.id,
        dueno_id: swap.duenoId,
        llave_id: swap.llaveId,
        monto_cop: swap.montoCop,
        usdc_micro: swap.usdcMicro,
        tasa_referencia: swap.tasaReferencia,
        tasa_aplicada: swap.tasaAplicada,
        spread: swap.spread,
        fuente_tasa: swap.fuenteTasa,
        creado_en: swap.creadoEn,
        vence_en: swap.venceEn,
        estado: "cotizado",
      });
      if (error) fallo("guardar la cotización", error, log);
    },
    async obtenerSwap(id) {
      if (!Uuid.safeParse(id).success) return null;
      const { data, error } = await cliente.from("belo_swaps").select("*").eq("id", id).maybeSingle();
      if (error) fallo("leer la cotización", error, log);
      return data ? aSwap(leer(FilaSwap, data, "belo_swaps", log)) : null;
    },
    async buscarPagoPorQr(llaveId, qrTrxid): Promise<PagoGuardado | null> {
      const { data, error } = await cliente
        .from("belo_pagos")
        .select("*")
        .eq("llave_id", llaveId)
        .eq("qr_trxid", qrTrxid)
        .maybeSingle();
      if (error) fallo("buscar el pago del QR", error, log);
      if (!data) return null;
      const f = leer(FilaPago, data, "belo_pagos", log);
      return { ...aPago(f), llaveId: f.llave_id };
    },
    guardarPago: soloPagoAtomico,
    obtenerResultado: soloPagoAtomico,
    guardarResultado: soloPagoAtomico,
  };

  return {
    // No atómica (ver cabecera). Las operaciones que mueven dinero lanzan.
    transaccion: (fn) => fn(tx),
  };
}

// ---------------------------------------------------------------------------
// Pago atómico
// ---------------------------------------------------------------------------

export type EntradaPago = Parameters<BeloGateway["pagos"]["ejecutar"]>[0];

export interface ResultadoPagoAtomico extends ResultadoPago {
  movimiento: {
    id: string;
    comercioNuevo: boolean;
    excepcionId: string | null;
    creadoEn: string;
  };
}

const EsquemaEntrada = z.object({
  duenoId: Uuid,
  llaveId: Uuid,
  intentoId: Uuid,
  swapId: Uuid,
  comercioLlave: z.string().min(1),
  qrTrxid: z.string().min(1).nullable(),
  claveIdempotencia: z.string().trim().min(1).max(200),
});

const FilaIntentoPropiedad = z.object({
  dueno_id: Uuid,
  llave_id: Uuid,
  comercio_llave: z.string(),
  qr_trxid: z.string().nullable(),
});

/**
 * Ejecuta el pago con `belo_ejecutar_pago` (una sola transacción en la base).
 *
 * La función SQL toma monto, comercio, llave y dueño del intento; antes de
 * llamarla se comprueba que el intento sea del dueño y la llave que pide el
 * llamador y que comercio y QR coincidan (columnas que no cambian después de
 * crear el intento). Así un intento ajeno nunca llega a la base.
 */
export async function ejecutarPagoAtomico(
  cliente: ClienteBelo,
  entrada: EntradaPago,
  log: Log = logServidor,
): Promise<ResultadoPagoAtomico> {
  const e = EsquemaEntrada.safeParse(entrada);
  if (!e.success) throw new ErrorPago("INTENTO_INVALIDO", MENSAJES_PAGO.INTENTO_INVALIDO);
  const p = e.data;

  const { data: fila, error: errLectura } = await cliente
    .from("intentos_pago")
    .select("dueno_id, llave_id, comercio_llave, qr_trxid")
    .eq("id", p.intentoId)
    .maybeSingle();
  if (errLectura) fallo("leer el intento", errLectura, log);
  const intento = fila ? leer(FilaIntentoPropiedad, fila, "intentos_pago", log) : null;
  if (
    !intento ||
    intento.dueno_id !== p.duenoId ||
    intento.llave_id !== p.llaveId ||
    intento.comercio_llave !== p.comercioLlave ||
    intento.qr_trxid !== p.qrTrxid
  ) {
    throw new ErrorPago("INTENTO_INVALIDO", MENSAJES_PAGO.INTENTO_INVALIDO);
  }

  const { data, error } = await cliente.rpc("belo_ejecutar_pago", {
    p_intento: p.intentoId,
    p_swap: p.swapId,
    p_clave: p.claveIdempotencia,
  });
  if (error) throw traducirErrorPago(error, log);

  const r = leer(RespuestaPago, data, "belo_ejecutar_pago", log);
  if (r.dueno_id !== p.duenoId || r.llave_id !== p.llaveId || r.intento_id !== p.intentoId) {
    // No debería ocurrir nunca: la función toma estos datos del intento ya comprobado.
    log("[belo] belo_ejecutar_pago devolvió un movimiento de otro intento");
    throw new ErrorAlmacenBelo("Respuesta inesperada de la base.");
  }
  return {
    pago: aPago(r.pago),
    usdcMicro: r.usdc_micro,
    tasaAplicada: r.tasa_aplicada,
    costoConversionCop: r.costo_conversion_cop,
    repetido: r.repetido,
    movimiento: {
      id: r.id,
      comercioNuevo: r.comercio_nuevo,
      excepcionId: r.excepcion_id,
      creadoEn: r.creado_en,
    },
  };
}
