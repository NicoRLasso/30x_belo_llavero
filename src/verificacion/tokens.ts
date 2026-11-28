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

/** Entero de la base (`bigint` puede llegar como texto). */
const Entero = z
  .union([z.number(), z.string().regex(/^-?\d+$/)])
  .transform(Number)
  .pipe(z.number().int().refine(Number.isSafeInteger));

const FilaReemplazada = z.object({ chat_id: Entero, telegram_message_id: Entero.nullable() });

export interface EnlaceCreado {
  id: string;
  token: string;
  /** Mensajes de ESE chat cuyos enlaces quedaron `reemplazado` (para quitarles el teclado). */
  mensajesReemplazados: number[];
}

/**
 * Pasos 3 y 4 de la emisión: marca como `reemplazado` los enlaces sin usar de
 * ese intento (salvo los que están en canje: `en_uso_hasta > ahora`) e inserta
 * el nuevo. No envía nada. Devuelve el id de la fila, el token en claro y los
 * mensajes del chat cuyos enlaces se reemplazaron.
 */
export async function crearEnlace(db: Db, datos: DatosEnlace): Promise<EnlaceCreado> {
  const r = EntradaEnlace.safeParse(datos);
  if (!r.success) throw new ErrorEnlace('Datos del enlace inválidos.');
  const d = r.data;
  const ahora = d.ahora.toISOString();

  // Dos actualizaciones (sin reserva / reserva ya vencida) en vez de un filtro `or`
  // armado a mano. Las que tienen `en_uso_hasta > ahora` (canje en curso) no se tocan.
  const reemplazo = { usado_en: ahora, resultado: 'reemplazado' };
  const columnas = 'chat_id, telegram_message_id';
  const { data: r1, error: e1 } = await db
    .from('verificaciones_pago')
    .update(reemplazo)
    .eq('intento_id', d.intentoId)
    .is('usado_en', null)
    .is('en_uso_hasta', null)
    .select(columnas);
  if (e1) falloBase('reemplazar enlaces anteriores', e1);
  const { data: r2, error: e2 } = await db
    .from('verificaciones_pago')
    .update(reemplazo)
    .eq('intento_id', d.intentoId)
    .is('usado_en', null)
    .lte('en_uso_hasta', ahora)
    .select(columnas);
  if (e2) falloBase('reemplazar enlaces anteriores', e2);
  const reemplazadas: unknown[] = [...(r1 ?? []), ...(r2 ?? [])];
  const mensajesReemplazados = [
    ...new Set(
      reemplazadas.flatMap((f) => {
        const p = FilaReemplazada.safeParse(f);
        return p.success && p.data.chat_id === d.chatId && p.data.telegram_message_id !== null ? [p.data.telegram_message_id] : [];
      }),
    ),
  ];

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
  return { id: fila.data.id, token, mensajesReemplazados };
}

/** Ventana del doble toque: un enlace sin usar creado hace menos que esto no se vuelve a emitir. */
export const VENTANA_DOBLE_TOQUE_S = 5;

/**
 * `true` si el intento ya tiene un enlace ENTREGADO (con `telegram_message_id`),
 * sin usar, sin reserva de canje y creado hace menos de `VENTANA_DOBLE_TOQUE_S`
 * (dos toques a Pagar seguidos). La edad se deduce de `expira_en` (mismo reloj
 * que lo escribió). Una fila sin mensaje (Telegram no aceptó el envío, o sigue
 * en vuelo) no cuenta: reintentar debe emitir y entregar el enlace.
 *
 * No cuenta el enlace cuyo propio mensaje es el que se tocó: tras una
 * recotización (S-167) ese mensaje pasa a tener Pagar, y tocarlo debe emitir.
 */
export async function hayEnlaceRecien(
  db: Db,
  intentoId: string,
  ahora: Date,
  mensajeTocado: number | null,
): Promise<boolean> {
  if (!z.uuid().safeParse(intentoId).success) return false;
  const limite = new Date(ahora.getTime() + (VIGENCIA_ENLACE_S - VENTANA_DOBLE_TOQUE_S) * 1000).toISOString();
  const { data, error } = await db
    .from('verificaciones_pago')
    .select('id, telegram_message_id')
    .eq('intento_id', intentoId)
    .is('usado_en', null)
    .is('en_uso_hasta', null)
    .gt('expira_en', limite);
  if (error) falloBase('leer los enlaces recientes', error);
  const FilaReciente = z.object({ telegram_message_id: Entero.nullable() });
  return (data ?? []).some((f: unknown) => {
    const r = FilaReciente.safeParse(f);
    if (!r.success) return true;
    const m = r.data.telegram_message_id;
    return m !== null && m !== mensajeTocado;
  });
}

/** `true` si el intento tiene un enlace sin usar y sin vencer (S-166, recordatorio de las esperas). */
export async function hayEnlaceVigente(db: Db, intentoId: string, ahora: Date): Promise<boolean> {
  if (!z.uuid().safeParse(intentoId).success) return false;
  const { data, error } = await db
    .from('verificaciones_pago')
    .select('id')
    .eq('intento_id', intentoId)
    .is('usado_en', null)
    .gt('expira_en', ahora.toISOString());
  if (error) falloBase('leer los enlaces vigentes', error);
  return (data ?? []).length > 0;
}

const FilaCerrada = z.object({ id: z.uuid(), chat_id: Entero, telegram_message_id: Entero.nullable() });
export type EnlaceCerrado = z.infer<typeof FilaCerrada>;

/**
 * Cancelación con enlaces vigentes (S-166): marca `usado_en = ahora,
 * resultado = 'cancelado'` en los enlaces sin usar del intento, salvo los que
 * están en canje (`en_uso_hasta > ahora`: el canje los cierra él). Devuelve los
 * cerrados (id, chat y mensaje) para quitarles el botón.
 */
export async function cerrarEnlacesPorCancelacion(db: Db, intentoId: string, ahora: Date): Promise<EnlaceCerrado[]> {
  if (!z.uuid().safeParse(intentoId).success) return [];
  const ahoraIso = ahora.toISOString();
  const cierre = { usado_en: ahoraIso, resultado: 'cancelado' };
  const columnas = 'id, chat_id, telegram_message_id';
  const sinReserva = await db
    .from('verificaciones_pago')
    .update(cierre)
    .eq('intento_id', intentoId)
    .is('usado_en', null)
    .is('en_uso_hasta', null)
    .select(columnas);
  if (sinReserva.error) falloBase('cerrar los enlaces del intento cancelado', sinReserva.error);
  const reservaVencida = await db
    .from('verificaciones_pago')
    .update(cierre)
    .eq('intento_id', intentoId)
    .is('usado_en', null)
    .lte('en_uso_hasta', ahoraIso)
    .select(columnas);
  if (reservaVencida.error) falloBase('cerrar los enlaces del intento cancelado', reservaVencida.error);
  const filas: unknown[] = [...(sinReserva.data ?? []), ...(reservaVencida.data ?? [])];
  return filas.flatMap((f) => {
    const r = FilaCerrada.safeParse(f);
    return r.success ? [r.data] : [];
  });
}

/**
 * Estado del enlace del intento para el recordatorio de las esperas:
 * `vigente` (hay uno sin usar y sin vencer), `vencido` (no hay vigente y uno
 * entregado venció sin usarse: su mensaje conserva "Pedir otro enlace") o
 * `ninguno`.
 */
export type EstadoEnlace = 'vigente' | 'vencido' | 'ninguno';

export async function estadoEnlace(db: Db, intentoId: string, ahora: Date): Promise<EstadoEnlace> {
  if (!z.uuid().safeParse(intentoId).success) return 'ninguno';
  if (await hayEnlaceVigente(db, intentoId, ahora)) return 'vigente';
  const { data, error } = await db
    .from('verificaciones_pago')
    .select('telegram_message_id')
    .eq('intento_id', intentoId)
    .is('usado_en', null)
    .lte('expira_en', ahora.toISOString());
  if (error) falloBase('leer los enlaces vencidos', error);
  const Entregado = z.object({ telegram_message_id: Entero });
  return (data ?? []).some((f: unknown) => Entregado.safeParse(f).success) ? 'vencido' : 'ninguno';
}

/**
 * Guarda el mensaje del chat que lleva el enlace (S-167 lo edita con el
 * comprobante). Devuelve `true` si, para entonces, el enlace ya no estaba sin
 * usar (otro toque lo reemplazó, o se canceló, mientras se enviaba): su mensaje
 * no debe quedar con botones.
 */
export async function guardarMensajeDeEnlace(db: Db, id: string, messageId: number): Promise<boolean> {
  if (!z.uuid().safeParse(id).success || !Number.isSafeInteger(messageId)) return false;
  const { data, error } = await db
    .from('verificaciones_pago')
    .update({ telegram_message_id: messageId })
    .eq('id', id)
    .select('usado_en');
  if (error) falloBase('guardar el mensaje del enlace', error);
  const Fila = z.object({ usado_en: z.string().nullable() });
  return (data ?? []).some((f: unknown) => {
    const r = Fila.safeParse(f);
    return r.success && r.data.usado_en !== null;
  });
}
