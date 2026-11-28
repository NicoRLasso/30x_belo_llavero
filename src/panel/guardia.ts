/**
 * Guardia común de las rutas `/api/panel/llaves/[id]/*` (S-120). En este orden:
 * 1. sesión: cada ruta llama a `exigirDueno()` por su cuenta (regla del panel) y,
 *    si falla, responde con `respuestaSesion`: sin sesión, 401;
 * 2. `Origin` (mismo patrón que `/api/demo/reiniciar`): ajeno, 403;
 * 3. la llave debe ser del espacio de la sesión: si no (o no existe, o el id no
 *    es un UUID), 404 idéntico, sin revelar si existe.
 * La llave se comprueba ANTES de leer el cuerpo: una llave ajena responde 404
 * aunque el cuerpo sea inválido.
 */
import "server-only";
import { z } from "zod";
import { NoAutorizado } from "@/auth/servidor";
import { origenPermitido } from "@/espacios/crear";
import { llaveEsDelEspacio } from "./reglas";

export const SIN_CACHE = { "Cache-Control": "private, no-store" } as const;

export function respuesta(cuerpo: Record<string, unknown>, status: number): Response {
  return Response.json(cuerpo, { status, headers: SIN_CACHE });
}

export type ResultadoGuardia =
  | { ok: true; duenoId: string; llaveId: string }
  | { ok: false; respuesta: Response };

/** Respuesta ante un fallo de `exigirDueno()`: 401 sin sesión, 500 en cualquier otro caso. */
export function respuestaSesion(e: unknown): Response {
  if (e instanceof NoAutorizado) return respuesta({ ok: false, motivo: "NO_AUTORIZADO" }, 401);
  console.error("[panel] No se pudo validar la sesión.");
  return respuesta({ ok: false, motivo: "ERROR_SESION" }, 500);
}

/** `duenoId` es el que devolvió `exigirDueno()` en la ruta: nunca sale de la petición. */
export async function guardiaLlave(
  request: Request,
  params: Promise<{ id: string }>,
  duenoId: string,
): Promise<ResultadoGuardia> {
  const appUrl = z.url({ protocol: /^https?$/ }).safeParse(process.env.APP_URL);
  if (!appUrl.success) {
    console.error("[panel] Falta o es inválida APP_URL (ver .env.example).");
    return { ok: false, respuesta: respuesta({ ok: false, motivo: "ERROR_CONFIGURACION" }, 500) };
  }
  if (!origenPermitido(request.headers.get("origin"), appUrl.data)) {
    return { ok: false, respuesta: respuesta({ ok: false, motivo: "ORIGEN_NO_PERMITIDO" }, 403) };
  }

  const { id } = await params;
  let esDelEspacio: boolean;
  try {
    esDelEspacio = await llaveEsDelEspacio(duenoId, id);
  } catch (e) {
    console.error(`[panel] ${e instanceof Error ? e.message : "No se pudo comprobar la llave."}`);
    return { ok: false, respuesta: respuesta({ ok: false, motivo: "ERROR_BASE" }, 500) };
  }
  if (!esDelEspacio) {
    return { ok: false, respuesta: respuesta({ ok: false, motivo: "LLAVE_NO_ENCONTRADA" }, 404) };
  }
  return { ok: true, duenoId, llaveId: id };
}

/** Lee el cuerpo JSON. `null` si no es JSON válido o es demasiado grande. */
export async function leerJson(request: Request): Promise<{ ok: true; valor: unknown } | { ok: false }> {
  const texto = await request.text();
  if (texto.length > 4096) return { ok: false };
  try {
    return { ok: true, valor: JSON.parse(texto) as unknown };
  } catch {
    return { ok: false };
  }
}
