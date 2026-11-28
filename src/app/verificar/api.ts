/**
 * S-168: cliente de las dos rutas de S-167. El token viaja SOLO en el cuerpo JSON (nunca en la URL),
 * sin cookies (`credentials: "omit"`) y sin referer. Nunca lanza: lo inesperado se vuelve `null`
 * y el controlador lo trata como `error`.
 *
 * PUNTO DE INTEGRACION con S-167: las rutas reales son `POST /api/verificacion/estado` y
 * `POST /api/verificacion/confirmar` (constantes de abajo). Si ya existen, esta pagina funciona
 * sin cambios; los dobles solo viven en los tests y en la verificacion manual.
 */
import type { RespuestaConfirmar, RespuestaEstado } from "./contrato-provisional";

export const RUTA_ESTADO = "/api/verificacion/estado";
export const RUTA_CONFIRMAR = "/api/verificacion/confirmar";

/** Lo minimo que se usa de `fetch`, para poder inyectar un doble en los tests de Node. */
export type FetchLike = (
  entrada: string,
  init: {
    method: "POST";
    headers: Record<string, string>;
    body: string;
    cache: "no-store";
    credentials: "omit";
    referrerPolicy: "no-referrer";
  },
) => Promise<{ json(): Promise<unknown> }>;

const SIN_DATOS = ["ya_pagado", "vencido", "cancelado", "invalido", "desactivado"] as const;
const SIN_DATOS_CONFIRMAR = ["ya_pagado", "vencido", "cancelado", "no_permitido", "invalido", "desactivado", "error"] as const;

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null;
}

function esMonto(valor: unknown): valor is number {
  return typeof valor === "number" && Number.isFinite(valor) && valor >= 0;
}

export function leerEstado(crudo: unknown): RespuestaEstado | null {
  if (!esObjeto(crudo)) return null;
  const { estado } = crudo;
  if (estado === "listo") {
    const { comercio, ciudad, montoCop, dueno, venceEn } = crudo;
    if (typeof comercio === "string" && typeof ciudad === "string" && esMonto(montoCop) && typeof dueno === "string" && typeof venceEn === "string") {
      return { estado, comercio, ciudad, montoCop, dueno, venceEn };
    }
    return null;
  }
  for (const s of SIN_DATOS) if (estado === s) return { estado: s };
  return null;
}

export function leerConfirmacion(crudo: unknown): RespuestaConfirmar | null {
  if (!esObjeto(crudo)) return null;
  const { estado } = crudo;
  if (estado === "pagado" || estado === "recotizado") {
    const { comercio, montoCop } = crudo;
    if (typeof comercio === "string" && esMonto(montoCop)) return { estado, comercio, montoCop };
    return null;
  }
  for (const s of SIN_DATOS_CONFIRMAR) if (estado === s) return { estado: s };
  return null;
}

async function pedir(ruta: string, token: string, enviar: FetchLike): Promise<unknown> {
  try {
    const r = await enviar(ruta, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token }),
      cache: "no-store",
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
    return await r.json();
  } catch {
    return null;
  }
}

export async function pedirEstado(token: string, enviar: FetchLike): Promise<RespuestaEstado | null> {
  return leerEstado(await pedir(RUTA_ESTADO, token, enviar));
}

export async function pedirConfirmacion(token: string, enviar: FetchLike): Promise<RespuestaConfirmar | null> {
  return leerConfirmacion(await pedir(RUTA_CONFIRMAR, token, enviar));
}
