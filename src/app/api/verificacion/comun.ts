/**
 * Piezas comunes de las dos rutas públicas de la verificación (S-167). El token
 * del cuerpo es la única autorización; aquí no hay sesión ni cookies.
 *
 * - Cuerpo JSON `{ "token": "<43 caracteres>" }`, máximo 1 KB, validado con Zod;
 *   cualquier otro → 400 `{ estado: 'invalido' }`, sin registrar el cuerpo.
 * - Si llega `Origin` y no es el de `APP_URL` → 403.
 * - Toda respuesta lleva `Cache-Control: no-store`, `Referrer-Policy: no-referrer`
 *   y `X-Robots-Tag: noindex`. Nada registra el token.
 */
import 'server-only';
import { z } from 'zod';
import { crearClienteAdmin } from '@/datos/admin';
import { telegramTolerante } from '@/telegram/procesar';
import type { DepsBot } from '@/telegram/contexto';
import { origenApp } from '@/verificacion/emitir';
import { FORMATO_TOKEN } from '@/verificacion/tokens';

export const MAX_BYTES_CUERPO = 1024;

const Cuerpo = z.strictObject({ token: z.string().regex(FORMATO_TOKEN) });

const CABECERAS = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex',
} as const;

export function responder(cuerpo: { estado: string }, status = 200): Response {
  return Response.json(cuerpo, { status, headers: CABECERAS });
}

/** Lee el cuerpo hasta `MAX_BYTES_CUERPO`; `null` si lo supera. */
async function leerCuerpo(req: Request): Promise<string | null> {
  const declarado = Number(req.headers.get('content-length') ?? '0');
  if (Number.isFinite(declarado) && declarado > MAX_BYTES_CUERPO) return null;
  if (!req.body) return '';
  const lector = req.body.getReader();
  const trozos: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    total += value.length;
    if (total > MAX_BYTES_CUERPO) {
      await lector.cancel().catch(() => undefined);
      return null;
    }
    trozos.push(value);
  }
  return Buffer.concat(trozos).toString('utf8');
}

/** `Origin` ausente (petición del mismo sitio sin la cabecera) o igual al de `APP_URL`. */
function origenPermitido(req: Request): boolean {
  const origen = req.headers.get('origin');
  if (origen === null) return true;
  const propio = origenApp();
  return propio !== null && origen === propio;
}

/**
 * Valida la petición. Devuelve el token o la respuesta de rechazo (403 / 400).
 */
export async function leerPeticion(req: Request): Promise<{ token: string } | { rechazo: Response }> {
  if (!origenPermitido(req)) return { rechazo: responder({ estado: 'invalido' }, 403) };
  let texto: string | null;
  try {
    texto = await leerCuerpo(req);
  } catch {
    texto = null;
  }
  if (texto === null) return { rechazo: responder({ estado: 'invalido' }, 400) };
  let json: unknown;
  try {
    json = JSON.parse(texto);
  } catch {
    return { rechazo: responder({ estado: 'invalido' }, 400) };
  }
  const r = Cuerpo.safeParse(json);
  if (!r.success) return { rechazo: responder({ estado: 'invalido' }, 400) };
  return { token: r.data.token };
}

/** Dependencias reales del canje (sin `belo`: `confirmarPago` usa el gateway del servidor). */
export function depsReales(): DepsBot {
  return { db: crearClienteAdmin(), telegram: telegramTolerante(), ahora: () => new Date() };
}
