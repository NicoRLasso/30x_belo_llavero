/**
 * Webhook de Telegram (S-112, técnico §3 y §4).
 *
 * 1. Cabecera `X-Telegram-Bot-Api-Secret-Token` contra TELEGRAM_WEBHOOK_SECRET
 *    en tiempo constante. Falta o no coincide → 401 sin leer el cuerpo.
 * 2. Cuerpo de más de 1 MB, JSON inválido o update que no cumple el esquema →
 *    200 sin procesar (Telegram no reintenta) y aviso sin el cuerpo.
 * 3. `update_id` registrado con clave única: si ya estaba → 200 sin procesar.
 * 4. 200 de inmediato; el trabajo corre después con `after()`.
 * Solo POST: los demás métodos reciben 405 de Next.
 */
import { timingSafeEqual } from 'node:crypto';
import { after } from 'next/server';
import { z } from 'zod';
import { tipoDeUpdate } from '@/telegram/enrutador';
import { depsReales, marcarUpdateNuevo, procesarUpdate } from '@/telegram/procesar';
import { updateSchema } from '@/telegram/tipos';

export const runtime = 'nodejs';
export const maxDuration = 60;
export const dynamic = 'force-dynamic';

const MAX_BYTES = 1024 * 1024;
const SecretoZ = z.string().regex(/^[A-Za-z0-9_-]{1,256}$/);

function secretoValido(recibido: string | null): boolean {
  const esperado = SecretoZ.safeParse(process.env.TELEGRAM_WEBHOOK_SECRET);
  if (!esperado.success) {
    console.error('[webhook] TELEGRAM_WEBHOOK_SECRET falta o no es válido; se rechaza todo');
    return false;
  }
  if (recibido === null || recibido.length > 256) return false;
  const a = Buffer.from(recibido, 'utf8');
  const b = Buffer.from(esperado.data, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/** Lee el cuerpo hasta `MAX_BYTES`; `null` si lo supera. */
async function leerCuerpo(req: Request): Promise<string | null> {
  const declarado = Number(req.headers.get('content-length') ?? '0');
  if (Number.isFinite(declarado) && declarado > MAX_BYTES) return null;
  if (!req.body) return '';
  const lector = req.body.getReader();
  const trozos: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    total += value.length;
    if (total > MAX_BYTES) {
      await lector.cancel().catch(() => undefined);
      return null;
    }
    trozos.push(value);
  }
  return Buffer.concat(trozos).toString('utf8');
}

const ok = (): Response => new Response('ok', { status: 200 });

export async function POST(req: Request): Promise<Response> {
  if (!secretoValido(req.headers.get('x-telegram-bot-api-secret-token'))) {
    return new Response(null, { status: 401 });
  }

  let texto: string | null;
  try {
    texto = await leerCuerpo(req);
  } catch {
    console.warn('[webhook] no se pudo leer el cuerpo; se ignora');
    return ok();
  }
  if (texto === null) {
    console.warn('[webhook] cuerpo de más de 1 MB; se ignora');
    return ok();
  }

  let json: unknown;
  try {
    json = JSON.parse(texto);
  } catch {
    console.warn('[webhook] cuerpo que no es JSON; se ignora');
    return ok();
  }

  const r = updateSchema.safeParse(json);
  if (!r.success) {
    const campos = [...new Set(r.error.issues.map((i) => i.path.join('.') || '(raíz)'))].slice(0, 5).join(', ');
    console.warn(`[webhook] update con forma inesperada (${campos}); se ignora`);
    return ok();
  }
  const update = r.data;
  if (tipoDeUpdate(update) === null) return ok(); // edited_message, channel_post…: no se atienden.

  let deps: ReturnType<typeof depsReales>;
  let nuevo: boolean;
  try {
    deps = depsReales();
    nuevo = await marcarUpdateNuevo(deps.db, update.update_id);
  } catch {
    // Nada se procesó: un no-2xx hace que Telegram lo reintente más tarde.
    console.error(`[webhook] no se pudo registrar el update ${update.update_id}; Telegram reintentará`);
    return new Response(null, { status: 503 });
  }
  if (!nuevo) return ok();

  after(() => procesarUpdate(update, deps));
  return ok();
}
