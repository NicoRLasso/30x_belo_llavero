/**
 * Enlaces de verificación de un solo uso (S-166). Mismo patrón que las
 * invitaciones (S-113): 32 bytes aleatorios en base64url (43 caracteres) y en
 * la base solo su sha256 en hex. El token en claro existe únicamente en el
 * botón que se manda a ese chat; nunca se registra ni se audita.
 *
 * Contrato para S-167: `hashDeToken`, `crearEnlace`, `FORMATO_TOKEN` y
 * `VIGENCIA_ENLACE_S`. No lee variables de entorno.
 */
import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';
import type { ClienteAdmin } from '@/datos/admin';

/** Vigencia del enlace: 10 minutos, menos que el cierre de las esperas (15 min). */
export const VIGENCIA_ENLACE_S = 600;

/** Forma exacta del token: base64url de 32 bytes. */
export const FORMATO_TOKEN = /^[A-Za-z0-9_-]{43}$/;

const FORMATO_SUFIJO = /^[0-9a-f]{8}$/;

export class ErrorEnlace extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'ErrorEnlace';
  }
}

export function generarToken(): string {
  return randomBytes(32).toString('base64url');
}

/** sha256 del token en hex (64 caracteres). */
export function hashDeToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

type Db = Pick<ClienteAdmin, 'from'>;

export interface DatosEnlace {
  duenoId: string;
  llaveId: string;
  intentoId: string;
  chatId: number;
  /** Cotización del botón tocado (8 hex) o `null`. */
  sufijo: string | null;
  ahora: Date;
}

const EntradaEnlace = z.object({
  duenoId: z.uuid(),
  llaveId: z.uuid(),
  intentoId: z.uuid(),
  chatId: z.number().int().refine(Number.isSafeInteger),
  sufijo: z.string().regex(FORMATO_SUFIJO).nullable(),
  ahora: z.date().refine((d) => !Number.isNaN(d.getTime())),
});

const FilaCreada = z.object({ id: z.uuid() });

function falloBase(que: string, error: { code?: string | null }): never {
  console.error(`[verificacion] error de base al ${que}: ${error.code ?? 'sin código'}`);
  throw new ErrorEnlace('No se pudo guardar el enlace de verificación.');
}

/**
 * Pasos 3 y 4 de la emisión: marca como `reemplazado` los enlaces sin usar de
 * ese intento (salvo los que están en canje: `en_uso_hasta > ahora`) e inserta
 * el nuevo. No envía nada. Devuelve el id de la fila y el token en claro.
 */
export async function crearEnlace(db: Db, datos: DatosEnlace): Promise<{ id: string; token: string }> {
  const r = EntradaEnlace.safeParse(datos);
  if (!r.success) throw new ErrorEnlace('Datos del enlace inválidos.');
  const d = r.data;
  const ahora = d.ahora.toISOString();

  // Dos actualizaciones (sin reserva / reserva ya vencida) en vez de un filtro `or`
  // armado a mano. Las que tienen `en_uso_hasta > ahora` (canje en curso) no se tocan.
  const reemplazo = { usado_en: ahora, resultado: 'reemplazado' };
  const { error: e1 } = await db
    .from('verificaciones_pago')
    .update(reemplazo)
    .eq('intento_id', d.intentoId)
    .is('usado_en', null)
    .is('en_uso_hasta', null);
  if (e1) falloBase('reemplazar enlaces anteriores', e1);
  const { error: e2 } = await db
    .from('verificaciones_pago')
    .update(reemplazo)
    .eq('intento_id', d.intentoId)
    .is('usado_en', null)
    .lte('en_uso_hasta', ahora);
  if (e2) falloBase('reemplazar enlaces anteriores', e2);

  const token = generarToken();
  const { data, error } = await db
    .from('verificaciones_pago')
    .insert({
      dueno_id: d.duenoId,
      llave_id: d.llaveId,
      intento_id: d.intentoId,
      chat_id: d.chatId,
      token_hash: hashDeToken(token),
      sufijo: d.sufijo,
      expira_en: new Date(d.ahora.getTime() + VIGENCIA_ENLACE_S * 1000).toISOString(),
    })
    .select('id')
    .single();
  if (error) falloBase('crear el enlace', error);
  const fila = FilaCreada.safeParse(data);
  if (!fila.success) throw new ErrorEnlace('Respuesta inesperada al crear el enlace.');
  return { id: fila.data.id, token };
}

/** Guarda el mensaje del chat que lleva el enlace (S-167 lo edita con el comprobante). */
export async function guardarMensajeDeEnlace(db: Db, id: string, messageId: number): Promise<void> {
  if (!z.uuid().safeParse(id).success || !Number.isSafeInteger(messageId)) return;
  const { error } = await db.from('verificaciones_pago').update({ telegram_message_id: messageId }).eq('id', id);
  if (error) falloBase('guardar el mensaje del enlace', error);
}
