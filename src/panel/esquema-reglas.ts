/**
 * Esquema de las reglas de una llave (S-120). Módulo puro, sin `server-only`:
 * el servidor lo usa para validar de verdad y el formulario para avisar rápido.
 * Lo que valida el navegador es comodidad; la barrera es la del servidor.
 */
import { z } from "zod";
import { MAX_MONTO_TRANSACCION_COP } from "@/dominio/reglas";
import type { Categoria, Periodo, Reglas } from "@/dominio/tipos";

export const CUPO_MIN_COP = 10_000;
export const CUPO_MAX_COP = 5_000_000;
export const TOPE_MIN_COP = 1_000;
export const PAGOS_DIA_MIN = 1;
export const PAGOS_DIA_MAX = 20;

/** Lista cerrada que el dueño puede permitir. `sin_categoria` nunca se permite. */
export const CATEGORIAS_EDITABLES = [
  "mercado",
  "salud",
  "servicios",
  "transporte",
  "restaurantes",
  "licores",
  "apuestas",
  "otros",
] as const satisfies readonly Categoria[];

export type CategoriaEditable = (typeof CATEGORIAS_EDITABLES)[number];

export const ETIQUETAS_CATEGORIA: Readonly<Record<CategoriaEditable, string>> = {
  mercado: "Mercado",
  salud: "Salud",
  servicios: "Servicios",
  transporte: "Transporte",
  restaurantes: "Restaurantes",
  licores: "Licores",
  apuestas: "Apuestas",
  otros: "Otros",
};

export const PERIODOS = ["mensual", "semanal"] as const satisfies readonly Periodo[];

export const CAMPOS_REGLAS = ["periodo", "cupoCop", "topePagoCop", "categorias", "maxPagosDia"] as const;
export type CampoReglas = (typeof CAMPOS_REGLAS)[number];
export type ErroresReglas = Partial<Record<CampoReglas, string>>;

const entero = (nombre: string) =>
  z.number({ error: `${nombre}: escribe un número.` }).int(`${nombre}: usa un número entero, sin decimales.`);

const EsquemaReglas = z
  .object({
    periodo: z.enum(PERIODOS, { error: "Elige mensual o semanal." }),
    cupoCop: entero("Cupo")
      .min(CUPO_MIN_COP, "El cupo mínimo es $10.000.")
      .max(CUPO_MAX_COP, "El cupo máximo es $5.000.000."),
    topePagoCop: entero("Tope por pago")
      .min(TOPE_MIN_COP, "El tope mínimo por pago es $1.000.")
      .max(MAX_MONTO_TRANSACCION_COP, "El tope supera el máximo por transacción."),
    categorias: z
      .array(z.enum(CATEGORIAS_EDITABLES, { error: "Hay una categoría que no existe." }), {
        error: "Elige al menos una categoría.",
      })
      .min(1, "Elige al menos una categoría."),
    maxPagosDia: entero("Pagos por día")
      .min(PAGOS_DIA_MIN, "Mínimo 1 pago por día.")
      .max(PAGOS_DIA_MAX, "Máximo 20 pagos por día."),
  })
  .superRefine((r, ctx) => {
    if (r.topePagoCop > r.cupoCop) {
      ctx.addIssue({ code: "custom", path: ["topePagoCop"], message: "El tope por pago no puede superar el cupo." });
    }
  });

export type ResultadoValidacion = { ok: true; reglas: Reglas } | { ok: false; errores: ErroresReglas };

/** Valida un cuerpo desconocido. Un mensaje por campo; las categorías repetidas se unifican. */
export function validarReglas(crudo: unknown): ResultadoValidacion {
  const r = EsquemaReglas.safeParse(crudo);
  if (r.success) {
    return { ok: true, reglas: { ...r.data, categorias: [...new Set<Categoria>(r.data.categorias)] } };
  }
  const errores: ErroresReglas = {};
  for (const issue of r.error.issues) {
    const campo = issue.path[0];
    const conocido = CAMPOS_REGLAS.find((c) => c === campo);
    if (conocido) errores[conocido] ??= issue.message;
  }
  // Un cuerpo que no es un objeto no tiene ruta: se reporta en todos los campos.
  if (Object.keys(errores).length === 0) {
    for (const c of CAMPOS_REGLAS) errores[c] = "Falta este dato.";
  }
  return { ok: false, errores };
}
