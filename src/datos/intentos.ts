/**
 * Intentos de pago (S-114): lo que la persona quiere pagar, leído del QR. Los
 * usan S-115 (pagar), S-117 (excepción), S-118 y S-124. Cliente admin
 * (service_role): quien llama ya resolvió la llave por el chat. Las filas se
 * validan con Zod; los errores de base no llevan datos.
 */
import 'server-only';
import { z } from 'zod';
import type { ClienteAdmin } from './admin';
import type { EstadoIntento, FilaIntentoPago, Json } from './tipos-db';

export class ErrorIntentos extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'ErrorIntentos';
  }
}

type Db = Pick<ClienteAdmin, 'from'>;

const Uuid = z.uuid();
const ESTADOS = ['propuesto', 'bloqueado', 'en_excepcion', 'aprobado_excepcion', 'pagado', 'cancelado'] as const;
const CATEGORIAS = [
  'mercado',
  'salud',
  'servicios',
  'transporte',
  'restaurantes',
  'licores',
  'apuestas',
  'otros',
  'sin_categoria',
] as const;
const Entero = z
  .union([z.number(), z.string().regex(/^-?\d+$/)])
  .transform(Number)
  .pipe(z.number().int());

const EsquemaIntento = z.object({
  id: Uuid,
  dueno_id: Uuid,
  llave_id: Uuid,
  qr: z.json(),
  comercio_llave: z.string(),
  comercio_nombre: z.string(),
  comercio_ciudad: z.string(),
  mcc: z.string(),
  categoria: z.enum(CATEGORIAS),
  monto_cop: Entero.pipe(z.number().min(1)),
  qr_trxid: z.string().nullable(),
  decision: z.json(),
  swap_id: Uuid.nullable(),
  estado: z.enum(ESTADOS),
  texto_persona: z.string().nullable(),
  telegram_message_id: Entero.nullable(),
  creado_en: z.string(),
});

export type Intento = z.infer<typeof EsquemaIntento>;

export interface NuevoIntento {
  duenoId: string;
  llaveId: string;
  qr: Json;
  comercioLlave: string;
  comercioNombre: string;
  comercioCiudad: string;
  mcc: string;
  categoria: FilaIntentoPago['categoria'];
  montoCop: number;
  qrTrxid: string | null;
  decision: Json;
  swapId: string | null;
  estado: 'propuesto' | 'bloqueado';
  /** Texto de la persona (máx. 300 caracteres; se recorta aquí). */
  textoPersona: string | null;
}

export const MAX_TEXTO_PERSONA = 300;

/** Recorta y limita el texto que acompaña al QR; `null` si queda vacío. */
export function limpiarTextoPersona(texto: string | null | undefined): string | null {
  if (typeof texto !== 'string') return null;
  const t = Array.from(texto.trim()).slice(0, MAX_TEXTO_PERSONA).join('');
  return t.length > 0 ? t : null;
}

function falloBase(que: string, error: { code?: string | null }): never {
  console.error(`[intentos] error de base al ${que}: ${error.code ?? 'sin código'}`);
  throw new ErrorIntentos('No se pudo acceder a los intentos de pago.');
}

function validar(dato: unknown): Intento {
  const r = EsquemaIntento.safeParse(dato);
  if (!r.success) {
    console.error('[intentos] fila inválida');
    throw new ErrorIntentos('Intento de pago inválido en la base.');
  }
  return r.data;
}

export async function crearIntento(db: Db, n: NuevoIntento): Promise<Intento> {
  if (!Number.isSafeInteger(n.montoCop) || n.montoCop <= 0) {
    throw new ErrorIntentos('El monto del intento debe ser un entero positivo.');
  }
  const { data, error } = await db
    .from('intentos_pago')
    .insert({
      dueno_id: n.duenoId,
      llave_id: n.llaveId,
      qr: n.qr,
      comercio_llave: n.comercioLlave,
      comercio_nombre: n.comercioNombre,
      comercio_ciudad: n.comercioCiudad,
      mcc: n.mcc,
      categoria: n.categoria,
      monto_cop: n.montoCop,
      qr_trxid: n.qrTrxid,
      decision: n.decision,
      swap_id: n.swapId,
      estado: n.estado,
      texto_persona: limpiarTextoPersona(n.textoPersona),
    })
    .select('*')
    .single();
  if (error) falloBase('crear el intento', error);
  return validar(data);
}

/**
 * Intento por id. Si se pasa `llaveId`, solo lo devuelve si es de esa llave
 * (el id del botón nunca basta por sí solo). `null` si no existe.
 */
export async function intentoPorId(db: Db, id: string, llaveId?: string): Promise<Intento | null> {
  if (!Uuid.safeParse(id).success) return null;
  let consulta = db.from('intentos_pago').select('*').eq('id', id);
  if (llaveId !== undefined) consulta = consulta.eq('llave_id', llaveId);
  const { data, error } = await consulta.maybeSingle();
  if (error) falloBase('leer el intento', error);
  return data ? validar(data) : null;
}

export interface CambiosIntento {
  estado?: EstadoIntento;
  swapId?: string | null;
  telegramMessageId?: number | null;
  decision?: Json;
}

/**
 * Actualiza campos del intento. `desde` limita el cambio a intentos que estén
 * en alguno de esos estados (comparar y cambiar en una sola operación).
 * Devuelve el intento actualizado, o `null` si no existe o no estaba en `desde`.
 */
export async function actualizarIntento(
  db: Db,
  id: string,
  cambios: CambiosIntento,
  desde?: readonly EstadoIntento[],
): Promise<Intento | null> {
  if (!Uuid.safeParse(id).success) return null;
  const fila: Partial<FilaIntentoPago> = {};
  if (cambios.estado !== undefined) fila.estado = cambios.estado;
  if (cambios.swapId !== undefined) fila.swap_id = cambios.swapId;
  if (cambios.telegramMessageId !== undefined) fila.telegram_message_id = cambios.telegramMessageId;
  if (cambios.decision !== undefined) fila.decision = cambios.decision;
  if (Object.keys(fila).length === 0) throw new ErrorIntentos('No hay cambios que guardar.');
  let consulta = db.from('intentos_pago').update(fila).eq('id', id);
  if (desde !== undefined) consulta = consulta.in('estado', [...desde]);
  const { data, error } = await consulta.select('*');
  if (error) falloBase('actualizar el intento', error);
  const filas = data ?? [];
  return filas.length > 0 ? validar(filas[0]) : null;
}

/**
 * Cancela los intentos `propuesto` y `bloqueado` de la llave, salvo `exceptoId`
 * (un QR nuevo reemplaza al anterior: el botón viejo deja de servir). No toca
 * los que ya están en excepción, aprobados, pagados o cancelados. Devuelve los
 * cancelados para poder quitarles los botones del chat.
 */
export async function cancelarPendientes(
  db: Db,
  llaveId: string,
  exceptoId: string,
): Promise<{ id: string; telegramMessageId: number | null }[]> {
  if (!Uuid.safeParse(llaveId).success || !Uuid.safeParse(exceptoId).success) return [];
  const { data, error } = await db
    .from('intentos_pago')
    .update({ estado: 'cancelado' })
    .eq('llave_id', llaveId)
    .in('estado', ['propuesto', 'bloqueado'])
    .neq('id', exceptoId)
    .select('id, telegram_message_id');
  if (error) falloBase('cancelar intentos anteriores', error);
  return z
    .array(z.object({ id: Uuid, telegram_message_id: Entero.nullable() }))
    .parse(data ?? [])
    .map((f) => ({ id: f.id, telegramMessageId: f.telegram_message_id }));
}

/** Nombre del dueño de la llave (para "Habla con <dueño>"); `null` si no se pudo leer. */
export async function nombreDeDueno(db: Db, duenoId: string): Promise<string | null> {
  if (!Uuid.safeParse(duenoId).success) return null;
  const { data, error } = await db.from('duenos').select('nombre').eq('id', duenoId).maybeSingle();
  if (error) {
    console.error(`[intentos] error de base al leer el dueño: ${error.code ?? 'sin código'}`);
    return null;
  }
  const r = z.object({ nombre: z.string().min(1) }).safeParse(data);
  return r.success ? r.data.nombre : null;
}
