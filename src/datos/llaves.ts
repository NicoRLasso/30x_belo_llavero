/**
 * Lecturas del servidor sobre llaves (S-106): las usan el bot y el flujo de
 * pago. Cliente admin (service_role); quien llama ya validó el chat o el
 * espacio. Toda fila se valida con Zod antes de llegar al motor de reglas.
 */
import "server-only";
import { z } from "zod";
import { inicioDia, inicioPeriodo } from "@/dominio/periodo";
import { evaluar } from "@/dominio/reglas";
import type {
  Categoria,
  Decision,
  EstadoLlave,
  PagoPropuesto,
  Reglas,
} from "@/dominio/tipos";
import { crearClienteAdmin, type ClienteAdmin } from "./admin";

export interface DepsLlaves {
  cliente: () => Pick<ClienteAdmin, "from">;
  log: (mensaje: string) => void;
}

const depsReales: DepsLlaves = {
  cliente: crearClienteAdmin,
  log: (m) => console.error(m),
};

/** Fallo al leer o validar datos de llaves. El mensaje no lleva datos. */
export class ErrorLecturaLlaves extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = "ErrorLecturaLlaves";
  }
}

const CATEGORIAS = [
  "mercado",
  "salud",
  "servicios",
  "transporte",
  "restaurantes",
  "licores",
  "apuestas",
  "otros",
  "sin_categoria",
] as const satisfies readonly Categoria[];

const Uuid = z.uuid();
const Entero = z
  .union([z.number(), z.string().regex(/^-?\d+$/)])
  .transform(Number)
  .pipe(z.number().int().min(Number.MIN_SAFE_INTEGER).max(Number.MAX_SAFE_INTEGER));
const EnteroNoNeg = Entero.pipe(z.number().min(0));
const EnteroPos = Entero.pipe(z.number().min(1));
const Decimal = z
  .union([z.number(), z.string().regex(/^-?\d+(\.\d+)?$/)])
  .transform(Number)
  .pipe(z.number().finite());
const CategoriaZ = z.enum(CATEGORIAS);

export const EsquemaLlave = z.object({
  id: Uuid,
  dueno_id: Uuid,
  nombre: z.string(),
  relacion: z.string(),
  ciudad: z.string(),
  estado: z.enum(["invitada", "activa", "congelada"]),
  telegram_chat_id: Entero.nullable(),
  periodo: z.enum(["mensual", "semanal"]),
  cupo_cop: EnteroPos,
  tope_pago_cop: EnteroPos,
  categorias: z.array(CategoriaZ),
  max_pagos_dia: EnteroPos,
  nota_estado: z.string().nullable(),
  creado_en: z.string(),
});

export type Llave = z.infer<typeof EsquemaLlave>;

export const EsquemaReglas = z.object({
  periodo: z.enum(["mensual", "semanal"]),
  cupoCop: z.number().int().min(1),
  topePagoCop: z.number().int().min(1),
  categorias: z.array(CategoriaZ),
  maxPagosDia: z.number().int().min(1),
});

export const EsquemaEstadoLlave = z.object({
  estado: z.enum(["invitada", "activa", "congelada"]),
  gastadoPeriodoCop: z.number().int().min(0),
  pagosHoy: z.number().int().min(0),
  comerciosPagados: z.array(z.string()),
});

const EsquemaPago = z.object({
  montoCop: z.number(),
  categoria: CategoriaZ,
  comercioLlave: z.string(),
});

/** Reglas de la llave para `evaluar` (S-104). */
export function reglasDe(llave: Llave): Reglas {
  return {
    periodo: llave.periodo,
    cupoCop: llave.cupo_cop,
    topePagoCop: llave.tope_pago_cop,
    categorias: llave.categorias,
    maxPagosDia: llave.max_pagos_dia,
  };
}

function camposConError(error: z.ZodError): string {
  return [...new Set(error.issues.map((i) => i.path.join(".") || "(raíz)"))].join(", ");
}

function validar<T>(esquema: z.ZodType<T>, dato: unknown, que: string, log: DepsLlaves["log"]): T {
  const r = esquema.safeParse(dato);
  if (!r.success) {
    log(`[llaves] fila inválida de ${que}: ${camposConError(r.error)}`);
    throw new ErrorLecturaLlaves("Datos de la llave inválidos en la base.");
  }
  return r.data;
}

function falloBase(que: string, error: { code?: string | null }, log: DepsLlaves["log"]): never {
  log(`[llaves] error de base al ${que}: ${error.code ?? "sin código"}`);
  throw new ErrorLecturaLlaves("No se pudieron leer los datos de la llave.");
}

const MAX_FILAS = 1000;

async function llavePor(
  columna: "id" | "telegram_chat_id",
  valor: string | number,
  deps: DepsLlaves,
): Promise<Llave | null> {
  const { data, error } = await deps.cliente().from("llaves").select("*").eq(columna, valor).maybeSingle();
  if (error) falloBase("leer la llave", error, deps.log);
  return data ? validar(EsquemaLlave, data, "llaves", deps.log) : null;
}

/** Llave vinculada a un chat de Telegram, o null. */
export async function llavePorChat(chatId: number, deps: DepsLlaves = depsReales): Promise<Llave | null> {
  if (!Number.isSafeInteger(chatId)) return null;
  return llavePor("telegram_chat_id", chatId, deps);
}

/** Llave por id, o null si no existe o el id no es un uuid. */
export async function llavePorId(id: string, deps: DepsLlaves = depsReales): Promise<Llave | null> {
  if (!Uuid.safeParse(id).success) return null;
  return llavePor("id", id, deps);
}

/**
 * Estado de la llave para `evaluar`: gastado del periodo (hora de Colombia,
 * `src/dominio/periodo.ts`, la misma definición que usa la función SQL),
 * pagos de hoy y comercios ya pagados (todos los pagos de la llave).
 */
export async function estadoDeLlave(
  llaveId: string,
  ahora: Date,
  deps: DepsLlaves = depsReales,
): Promise<EstadoLlave> {
  if (!Uuid.safeParse(llaveId).success || Number.isNaN(ahora.getTime())) {
    throw new ErrorLecturaLlaves("Llave o fecha inválidas.");
  }
  const cliente = deps.cliente();

  const { data: fLlave, error: e1 } = await cliente
    .from("llaves")
    .select("estado, periodo")
    .eq("id", llaveId)
    .maybeSingle();
  if (e1) falloBase("leer la llave", e1, deps.log);
  if (!fLlave) throw new ErrorLecturaLlaves("La llave no existe.");
  const llave = validar(EsquemaLlave.pick({ estado: true, periodo: true }), fLlave, "llaves", deps.log);

  const desde = inicioPeriodo(llave.periodo, ahora).toISOString();
  const { data: fMovs, error: e2, count: cMovs } = await cliente
    .from("movimientos")
    .select("monto_cop", { count: "exact" })
    .eq("llave_id", llaveId)
    .gte("creado_en", desde)
    .range(0, MAX_FILAS - 1);
  if (e2) falloBase("leer los movimientos", e2, deps.log);
  const movs = validar(z.array(z.object({ monto_cop: EnteroPos })), fMovs ?? [], "movimientos", deps.log);
  if ((cMovs ?? movs.length) > movs.length) {
    // No sumar de menos: un gastado truncado dejaría pasar pagos que superan el cupo.
    deps.log("[llaves] demasiados movimientos en el periodo para sumarlos en una lectura");
    throw new ErrorLecturaLlaves("No se pudo calcular el gastado del periodo.");
  }

  const { error: e3, count: cHoy } = await cliente
    .from("movimientos")
    .select("id", { count: "exact", head: true })
    .eq("llave_id", llaveId)
    .gte("creado_en", inicioDia(ahora).toISOString());
  if (e3) falloBase("contar los pagos de hoy", e3, deps.log);

  const { data: fPagos, error: e4, count: cPagos } = await cliente
    .from("belo_pagos")
    .select("comercio_llave", { count: "exact" })
    .eq("llave_id", llaveId)
    .range(0, MAX_FILAS - 1);
  if (e4) falloBase("leer los comercios pagados", e4, deps.log);
  const pagos = validar(z.array(z.object({ comercio_llave: z.string() })), fPagos ?? [], "belo_pagos", deps.log);
  if ((cPagos ?? pagos.length) > pagos.length) {
    deps.log("[llaves] demasiados pagos para listar los comercios en una lectura");
    throw new ErrorLecturaLlaves("No se pudieron leer los comercios pagados.");
  }

  return validar(
    EsquemaEstadoLlave,
    {
      estado: llave.estado,
      gastadoPeriodoCop: movs.reduce((s, m) => s + m.monto_cop, 0),
      pagosHoy: cHoy ?? 0,
      comerciosPagados: [...new Set(pagos.map((p) => p.comercio_llave))],
    },
    "estado de la llave",
    deps.log,
  );
}

export interface MovimientoResumen {
  id: string;
  montoCop: number;
  usdcMicro: number;
  tasaAplicada: number;
  costoConversionCop: number;
  comercioNombre: string;
  comercioCiudad: string;
  categoria: Categoria;
  comercioNuevo: boolean;
  excepcionId: string | null;
  creadoEn: string;
}

const FilaMovimiento = z.object({
  id: Uuid,
  monto_cop: EnteroPos,
  usdc_micro: EnteroPos,
  tasa_aplicada: Decimal,
  costo_conversion_cop: EnteroNoNeg,
  comercio_nombre: z.string(),
  comercio_ciudad: z.string(),
  categoria: CategoriaZ,
  comercio_nuevo: z.boolean(),
  excepcion_id: Uuid.nullable(),
  creado_en: z.string(),
});

/** Últimos `n` movimientos de la llave (1 a 50), del más reciente al más antiguo. */
export async function ultimosMovimientos(
  llaveId: string,
  n: number,
  deps: DepsLlaves = depsReales,
): Promise<MovimientoResumen[]> {
  if (!Uuid.safeParse(llaveId).success) return [];
  const limite = z.number().int().min(1).max(50).safeParse(n);
  if (!limite.success) throw new ErrorLecturaLlaves("n debe ser un entero de 1 a 50.");
  const { data, error } = await deps
    .cliente()
    .from("movimientos")
    .select(
      "id, monto_cop, usdc_micro, tasa_aplicada, costo_conversion_cop, comercio_nombre, comercio_ciudad, categoria, comercio_nuevo, excepcion_id, creado_en",
    )
    .eq("llave_id", llaveId)
    .order("creado_en", { ascending: false })
    .limit(limite.data);
  if (error) falloBase("leer los movimientos", error, deps.log);
  return validar(z.array(FilaMovimiento), data ?? [], "movimientos", deps.log).map((m) => ({
    id: m.id,
    montoCop: m.monto_cop,
    usdcMicro: m.usdc_micro,
    tasaAplicada: m.tasa_aplicada,
    costoConversionCop: m.costo_conversion_cop,
    comercioNombre: m.comercio_nombre,
    comercioCiudad: m.comercio_ciudad,
    categoria: m.categoria,
    comercioNuevo: m.comercio_nuevo,
    excepcionId: m.excepcion_id,
    creadoEn: m.creado_en,
  }));
}

/**
 * `evaluar` (S-104) con reglas, estado y pago validados con Zod. `evaluar`
 * nunca lanza y convierte cualquier error interno en `datos_invalidos`; para
 * no ocultar un fallo de programación, ese caso se registra en el servidor
 * (solo nombres de campos, nunca valores).
 */
export function evaluarConRegistro(
  reglas: Reglas,
  estado: EstadoLlave,
  pago: PagoPropuesto,
  opciones?: { excepcionAprobada?: boolean },
  log: DepsLlaves["log"] = depsReales.log,
): Decision {
  const invalido: Decision = { tipo: "bloqueado", motivos: ["datos_invalidos"] };
  const rR = EsquemaReglas.safeParse(reglas);
  const rE = EsquemaEstadoLlave.safeParse(estado);
  const rP = EsquemaPago.safeParse(pago);
  if (!rR.success || !rE.success || !rP.success) {
    const partes = [
      rR.success ? null : `reglas(${camposConError(rR.error)})`,
      rE.success ? null : `estado(${camposConError(rE.error)})`,
      rP.success ? null : `pago(${camposConError(rP.error)})`,
    ].filter((x): x is string => x !== null);
    log(`[llaves] datos inválidos para evaluar: ${partes.join(" ")}`);
    return invalido;
  }
  const decision = evaluar(rR.data, rE.data, rP.data, opciones);
  if (decision.tipo === "bloqueado" && decision.motivos.includes("datos_invalidos")) {
    log("[llaves] evaluar devolvió datos_invalidos con datos que pasaron Zod: posible fallo de programación");
  }
  return decision;
}
