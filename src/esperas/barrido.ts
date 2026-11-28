/**
 * Barrido de esperas (S-145). Cada llamada encuentra las esperas vencidas de la
 * persona y actúa como mucho una vez por cada una: recordatorio "Sigo aquí" a
 * los 5 minutos y cierre a los 15. Quién lo llama cada minuto es S-147.
 *
 * Esperas que mira (solo de espacios no vencidos):
 *  - `propuesta`: intento `propuesto` con mensaje enviado (`telegram_message_id`).
 *  - `aprobado`:  intento `aprobado_excepcion`. Solo recordatorio, NUNCA se cierra.
 *  - `valor`:     conversación `esperando_monto` vigente.
 *  - `motivo`:    conversación `esperando_motivo` vigente.
 *
 * Inicio de la espera: propuesta → el más reciente entre `creado_en` del intento
 * y `resuelta_en` de su solicitud (tras "subir límite" el intento vuelve a
 * `propuesto` y la espera empieza con la respuesta del dueño, no con el QR);
 * aprobado → `resuelta_en` de la solicitud; conversación → `creado_en` (que
 * `fijar` reinicia cada vez).
 *
 * Aviso del dueño (S-146): una solicitud de excepción `pendiente` con 5 minutos o
 * más sin respuesta (y no más de `MAX_EDAD_AVISO_S`) genera UN aviso a la persona.
 * No cambia la solicitud ni el intento. Se reclama con `update solicitudes_excepcion
 * set aviso_espera_en … where aviso_espera_en is null and estado = 'pendiente'
 * returning`; solo quien recibe la fila envía, y la marca queda aunque Telegram falle.
 *
 * Garantías:
 *  - Idempotente y seguro con barridos simultáneos: cada acción se RECLAMA en la
 *    base con una actualización condicional que devuelve filas, y solo quien
 *    recibe la fila escribe al chat. Recordatorio: `update … set recordado_en
 *    where recordado_en is null …`. Cierre de un intento: `actualizarIntento(…,
 *    ['propuesto'])` (el mismo paso del botón Cancelar). Cierre de una
 *    conversación: `delete … where creado_en = <el leído> returning`.
 *  - Nunca toca un intento con una solicitud `pendiente` ni una conversación
 *    `esperando_motivo` cuyo intento ya tiene solicitud.
 *  - Nunca toca un intento que no esté en `propuesto` (pagado, cancelado…): si
 *    el reclamo no actualiza nada, no se envía ni se edita nada.
 *  - No mueve plata: no importa nada de `src/pagos` ni de `src/belo` y no llama
 *    funciones SQL (`rpc`). Cancelar es solo cambiar el estado del intento.
 *  - Solo escribe al chat si la llave sigue vinculada a ese chat; si no, la
 *    espera se procesa (y se cierra) sin escribir a nadie.
 *  - Envío como mucho una vez: la marca se pone ANTES de enviar. Si Telegram
 *    falla, la marca queda (no se reintenta, ni ahora ni en el próximo barrido)
 *    y la auditoría lo dice con `enviado: false`; los conteos solo suman
 *    mensajes que Telegram aceptó (salvo cierres, que cuentan la espera cerrada).
 *  - Tope de trabajo: como mucho `MAX_ESPERAS_POR_BARRIDO` acciones por llamada
 *    y `PRESUPUESTO_MS` de tiempo; lo que quede lo recoge el siguiente barrido.
 *  - Llave congelada: no se recuerda (propuesta ni aprobado); el cierre sigue.
 *  - Espera de más de `MAX_EDAD_AVISO_S`: se cierra en silencio, nunca se recuerda.
 */
import 'server-only';
import { z } from 'zod';
import type { ClienteAdmin } from '@/datos/admin';
import { registrar } from '@/datos/auditoria';
import { actualizarIntento, nombreDeDueno } from '@/datos/intentos';
import type { TelegramTolerante } from '@/telegram/contexto';
import {
  avisoEsperaDueno,
  CIERRE_PAGO,
  cierreMotivo,
  PROPUESTA_CERRADA,
  RECORDATORIO_VALOR,
  recordatorioAprobado,
  recordatorioMotivo,
  recordatorioPropuesta,
} from '@/telegram/plantillas/esperas';
import {
  recordatorioAprobadoConEnlace,
  recordatorioAprobadoConEnlaceVencido,
  recordatorioPropuestaConEnlace,
  recordatorioPropuestaConEnlaceVencido,
} from '@/telegram/plantillas/verificacion';
import { verificacionActiva } from '@/verificacion/interruptor';
import { estadoEnlace, type EstadoEnlace } from '@/verificacion/tokens';

/** Segundos desde el inicio de la espera hasta el recordatorio (decisión del usuario, 28-nov). */
export const RECORDATORIO_S = 300;
/** Segundos desde el inicio de la espera hasta el cierre (decisión del usuario, 28-nov). */
export const CIERRE_S = 900;
/**
 * Segundos desde que se creó una solicitud de excepción pendiente hasta el aviso
 * "el dueño todavía no responde" (S-146; decisión del usuario, 28-nov).
 */
export const ESPERA_DUENO_S = 300;
/** Acciones (recordatorios + cierres + avisos del dueño) como máximo por llamada. */
export const MAX_ESPERAS_POR_BARRIDO = 50;
/**
 * Antigüedad máxima (segundos) para escribirle a la persona. Una espera más vieja
 * (por ejemplo, la primera vez que se enciende el disparador) se cierra en
 * silencio y nunca se recuerda: no llegan avisos a destiempo.
 */
export const MAX_EDAD_AVISO_S = 3600;
/** Presupuesto de tiempo por llamada (ms): pasado esto no se empieza otra acción (la ruta tiene 60 s). */
export const PRESUPUESTO_MS = 45_000;
/** Filas candidatas que se leen por tipo, para que filas sin acción no tapen a las que sí. */
const FILAS_POR_CONSULTA = 200;

const DUENO_DESCONOCIDO = 'quien te dio la llave';

type Db = Pick<ClienteAdmin, 'from'>;

export interface DepsBarrido {
  db: Db;
  telegram: Pick<TelegramTolerante, 'enviar' | 'editar'>;
  ahora: () => Date;
  log?: (mensaje: string) => void;
  /** Reloj para el presupuesto de tiempo (ms); por defecto `Date.now`. */
  cronometro?: () => number;
}

export interface OpcionesBarrido {
  /** Tope de acciones de esta llamada (1 a `MAX_ESPERAS_POR_BARRIDO`). */
  limite?: number;
  /** Solo pruebas de integración: limita el barrido a estos espacios. La ruta no lo usa. */
  soloDuenos?: readonly string[];
}

export interface ResultadoBarrido {
  /** Recordatorios que Telegram aceptó. */
  recordatorios: number;
  /** Esperas cerradas (con o sin mensaje). */
  cierres: number;
  /** Avisos "el dueño todavía no responde" que Telegram aceptó (S-146). */
  avisos: number;
}

export type TipoEspera = 'propuesta' | 'aprobado' | 'valor' | 'motivo';
export type Accion = 'recordatorio' | 'cierre' | 'cierre_silencioso';

export class ErrorBarrido extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'ErrorBarrido';
  }
}

/**
 * Qué toca hacer con una espera (función pura). `edadS` en segundos desde el
 * inicio. `aprobado` nunca se cierra. Una espera que ya pasó el cierre sin
 * recordatorio (por ejemplo, el barrido no corrió) se cierra sin recordar. Con
 * más de `MAX_EDAD_AVISO_S` se cierra en silencio y nunca se recuerda. Con la
 * llave `congelada` no se recuerda (el recordatorio invita a tocar Pagar).
 */
export function accionDe(tipo: TipoEspera, edadS: number, recordado: boolean, congelada = false): Accion | null {
  if (!Number.isFinite(edadS)) return null;
  if (edadS > MAX_EDAD_AVISO_S) return tipo === 'aprobado' ? null : 'cierre_silencioso';
  if (tipo !== 'aprobado' && edadS >= CIERRE_S) return 'cierre';
  if (!recordado && !congelada && edadS >= RECORDATORIO_S) return 'recordatorio';
  return null;
}

/**
 * ¿Toca avisar que el dueño no responde? (función pura, S-146). `edadS` son los
 * segundos desde que se creó la solicitud pendiente. Desde `ESPERA_DUENO_S`
 * hasta `MAX_EDAD_AVISO_S`; más viejo que eso nunca se avisa (sin avisos a destiempo).
 */
export function debeAvisarDueno(edadS: number): boolean {
  return Number.isFinite(edadS) && edadS >= ESPERA_DUENO_S && edadS <= MAX_EDAD_AVISO_S;
}

// ---------------------------------------------------------------------------
// Filas (validadas con Zod; una fila inválida se salta)
// ---------------------------------------------------------------------------

const Uuid = z.uuid();
const Entero = z
  .union([z.number(), z.string().regex(/^-?\d+$/)])
  .transform(Number)
  .pipe(z.number().int().refine(Number.isSafeInteger));
const Fecha = z.string().refine((s) => !Number.isNaN(Date.parse(s)));

const IntentoZ = z.object({
  id: Uuid,
  dueno_id: Uuid,
  llave_id: Uuid,
  comercio_nombre: z.string(),
  monto_cop: Entero.pipe(z.number().min(1)),
  decision: z.json(),
  estado: z.enum(['propuesto', 'aprobado_excepcion']),
  telegram_message_id: Entero.nullable(),
  recordado_en: Fecha.nullable(),
  creado_en: Fecha,
});
type IntentoFila = z.infer<typeof IntentoZ>;

const ConversacionZ = z.object({
  chat_id: Entero,
  dueno_id: Uuid,
  estado: z.enum(['esperando_monto', 'esperando_motivo']),
  contexto: z.json(),
  recordado_en: Fecha.nullable(),
  creado_en: Fecha,
});
type ConversacionFila = z.infer<typeof ConversacionZ>;

const SolicitudZ = z.object({
  intento_id: Uuid,
  estado: z.enum(['pendiente', 'aprobada_una_vez', 'limite_subido', 'rechazada']),
  resuelta_en: Fecha.nullable(),
});
type SolicitudFila = z.infer<typeof SolicitudZ>;

const EspacioZ = z.object({ dueno_id: Uuid, expira_en: Fecha });
const LlaveZ = z.object({
  id: Uuid,
  dueno_id: Uuid,
  telegram_chat_id: Entero.nullable(),
  estado: z.enum(['invitada', 'activa', 'congelada']),
});
type LlaveFila = z.infer<typeof LlaveZ>;
const VinculoZ = z.object({ llave_id: Uuid, creado_en: Fecha });
const ContextoMotivoZ = z.object({ intentoId: Uuid });
const MontoEscritoZ = z.object({ montoEscrito: z.literal(true) });

const COLS_INTENTO =
  'id, dueno_id, llave_id, comercio_nombre, monto_cop, decision, estado, telegram_message_id, recordado_en, creado_en';

interface Espera {
  tipo: TipoEspera;
  duenoId: string;
  llaveId: string | null;
  /** Chat al que se puede escribir; `null` si la llave ya no está vinculada a ese chat. */
  chat: number | null;
  inicioMs: number;
  recordado: boolean;
  /** La llave del intento está congelada: no se recuerda (sí se cierra). */
  congelada: boolean;
  intento?: IntentoFila;
  conversacion?: ConversacionFila;
  /** Intento de la conversación `esperando_motivo`. */
  intentoMotivo?: string;
}

function filasValidas<T>(esquema: z.ZodType<T>, datos: unknown, que: string, log: (m: string) => void): T[] {
  const lista = Array.isArray(datos) ? datos : [];
  const validas: T[] = [];
  for (const d of lista) {
    const r = esquema.safeParse(d);
    if (r.success) validas.push(r.data);
    else log(`[esperas] fila inválida de ${que}; se salta`);
  }
  return validas;
}

function falloLectura(que: string, error: { code?: string | null }, log: (m: string) => void): never {
  log(`[esperas] error de base al leer ${que}: ${error.code ?? 'sin código'}`);
  throw new ErrorBarrido('No se pudieron leer las esperas.');
}

const ms = (iso: string): number => Date.parse(iso);

// ---------------------------------------------------------------------------
// Lectura de candidatos
// ---------------------------------------------------------------------------

async function leerEsperas(deps: DepsBarrido, ahora: Date, soloDuenos: readonly string[] | undefined): Promise<Espera[]> {
  const log = deps.log ?? ((m: string) => console.error(m));
  const db = deps.db;
  const ahoraIso = ahora.toISOString();
  const desdeRecordatorio = new Date(ahora.getTime() - RECORDATORIO_S * 1000).toISOString();

  let qPropuestos = db
    .from('intentos_pago')
    .select(COLS_INTENTO)
    .eq('estado', 'propuesto')
    .not('telegram_message_id', 'is', null)
    .lte('creado_en', desdeRecordatorio);
  let qAprobados = db.from('intentos_pago').select(COLS_INTENTO).eq('estado', 'aprobado_excepcion').is('recordado_en', null);
  let qConversaciones = db
    .from('conversaciones')
    .select('chat_id, dueno_id, estado, contexto, recordado_en, creado_en')
    .gt('expira_en', ahoraIso)
    .lte('creado_en', desdeRecordatorio);
  if (soloDuenos !== undefined) {
    qPropuestos = qPropuestos.in('dueno_id', [...soloDuenos]);
    qAprobados = qAprobados.in('dueno_id', [...soloDuenos]);
    qConversaciones = qConversaciones.in('dueno_id', [...soloDuenos]);
  }
  // Las más recientes primero: filas viejas sin acción (espacios vencidos) no tapan a las vivas.
  const [rP, rA, rC] = await Promise.all([
    qPropuestos.order('creado_en', { ascending: false }).limit(FILAS_POR_CONSULTA),
    qAprobados.order('creado_en', { ascending: false }).limit(FILAS_POR_CONSULTA),
    qConversaciones.order('creado_en', { ascending: false }).limit(FILAS_POR_CONSULTA),
  ]);
  if (rP.error) falloLectura('los intentos propuestos', rP.error, log);
  if (rA.error) falloLectura('los intentos aprobados', rA.error, log);
  if (rC.error) falloLectura('las conversaciones', rC.error, log);
  const intentos = [
    ...filasValidas(IntentoZ, rP.data, 'intentos_pago', log),
    ...filasValidas(IntentoZ, rA.data, 'intentos_pago', log),
  ];
  const convs = filasValidas(ConversacionZ, rC.data, 'conversaciones', log);
  if (intentos.length === 0 && convs.length === 0) return [];

  // Datos relacionados, en lote.
  const motivoDe = new Map<number, string>();
  for (const c of convs) {
    if (c.estado !== 'esperando_motivo') continue;
    const r = ContextoMotivoZ.safeParse(c.contexto);
    if (r.success) motivoDe.set(c.chat_id, r.data.intentoId);
  }
  const idsIntento = [...new Set([...intentos.map((i) => i.id), ...motivoDe.values()])];
  const duenos = [...new Set([...intentos.map((i) => i.dueno_id), ...convs.map((c) => c.dueno_id)])];
  const idsLlave = [...new Set(intentos.map((i) => i.llave_id))];
  const chats = [...new Set(convs.map((c) => c.chat_id))];

  const vacio = { data: [], error: null };
  const [rS, rE, rL, rLC, rV] = await Promise.all([
    idsIntento.length > 0
      ? db.from('solicitudes_excepcion').select('intento_id, estado, resuelta_en').in('intento_id', idsIntento)
      : vacio,
    db.from('espacios').select('dueno_id, expira_en').in('dueno_id', duenos),
    idsLlave.length > 0 ? db.from('llaves').select('id, dueno_id, telegram_chat_id, estado').in('id', idsLlave) : vacio,
    chats.length > 0 ? db.from('llaves').select('id, dueno_id, telegram_chat_id, estado').in('telegram_chat_id', chats) : vacio,
    // Vínculos nuevos de la llave (S-113 los audita): si la llave se vinculó a un chat
    // después de la propuesta, ese chat no es el de la propuesta.
    idsLlave.length > 0
      ? db.from('auditoria').select('llave_id, creado_en').eq('evento', 'llave_vinculada').in('llave_id', idsLlave)
      : vacio,
  ]);
  if (rS.error) falloLectura('las solicitudes', rS.error, log);
  if (rE.error) falloLectura('los espacios', rE.error, log);
  if (rL.error) falloLectura('las llaves', rL.error, log);
  if (rLC.error) falloLectura('las llaves por chat', rLC.error, log);
  if (rV.error) falloLectura('los vínculos', rV.error, log);

  const solicitudes = new Map<string, SolicitudFila>();
  for (const s of filasValidas(SolicitudZ, rS.data, 'solicitudes_excepcion', log)) solicitudes.set(s.intento_id, s);
  const espaciosVivos = new Set(
    filasValidas(EspacioZ, rE.data, 'espacios', log)
      .filter((e) => ms(e.expira_en) > ahora.getTime())
      .map((e) => e.dueno_id),
  );
  const llaves = new Map<string, LlaveFila>();
  for (const l of filasValidas(LlaveZ, rL.data, 'llaves', log)) llaves.set(l.id, l);
  const llavePorChat = new Map<number, LlaveFila>();
  for (const l of filasValidas(LlaveZ, rLC.data, 'llaves', log)) {
    if (l.telegram_chat_id !== null) llavePorChat.set(l.telegram_chat_id, l);
  }
  const ultimoVinculo = new Map<string, number>();
  for (const v of filasValidas(VinculoZ, rV.data, 'auditoria', log)) {
    ultimoVinculo.set(v.llave_id, Math.max(ultimoVinculo.get(v.llave_id) ?? 0, ms(v.creado_en)));
  }

  const esperas: Espera[] = [];
  for (const i of intentos) {
    if (!espaciosVivos.has(i.dueno_id)) continue;
    const sol = solicitudes.get(i.id);
    if (sol?.estado === 'pendiente') continue; // el dueño todavía decide: no se toca
    const creado = ms(i.creado_en);
    let inicioMs: number;
    if (i.estado === 'aprobado_excepcion') {
      if (sol?.resuelta_en == null) continue; // sin hora de aprobación no hay desde cuándo contar
      inicioMs = ms(sol.resuelta_en);
    } else {
      inicioMs = sol?.resuelta_en != null ? Math.max(creado, ms(sol.resuelta_en)) : creado;
    }
    const llave = llaves.get(i.llave_id);
    const vinculada =
      llave !== undefined &&
      llave.dueno_id === i.dueno_id &&
      llave.telegram_chat_id !== null &&
      (ultimoVinculo.get(i.llave_id) ?? 0) <= creado;
    esperas.push({
      tipo: i.estado === 'aprobado_excepcion' ? 'aprobado' : 'propuesta',
      duenoId: i.dueno_id,
      llaveId: i.llave_id,
      chat: vinculada ? llave.telegram_chat_id : null,
      inicioMs,
      recordado: i.recordado_en !== null,
      congelada: llave?.estado === 'congelada',
      intento: i,
    });
  }
  for (const c of convs) {
    if (!espaciosVivos.has(c.dueno_id)) continue;
    const intentoMotivo = motivoDe.get(c.chat_id);
    // La solicitud ya existe (en cualquier estado): la conversación de motivo no se toca.
    if (intentoMotivo !== undefined && solicitudes.has(intentoMotivo)) continue;
    const llave = llavePorChat.get(c.chat_id);
    const vinculada = llave !== undefined && llave.dueno_id === c.dueno_id;
    esperas.push({
      tipo: c.estado === 'esperando_monto' ? 'valor' : 'motivo',
      duenoId: c.dueno_id,
      llaveId: vinculada ? llave.id : null,
      chat: vinculada ? c.chat_id : null,
      inicioMs: ms(c.creado_en),
      recordado: c.recordado_en !== null,
      congelada: false,
      conversacion: c,
      ...(intentoMotivo !== undefined ? { intentoMotivo } : {}),
    });
  }
  return esperas;
}

// ---------------------------------------------------------------------------
// Solicitudes de excepción pendientes (S-146)
// ---------------------------------------------------------------------------

const SolicitudAvisoZ = z.object({
  id: Uuid,
  dueno_id: Uuid,
  llave_id: Uuid,
  intento_id: Uuid,
  creado_en: Fecha,
});
const IntentoAvisoZ = z.object({
  id: Uuid,
  estado: z.enum(['propuesto', 'bloqueado', 'en_excepcion', 'aprobado_excepcion', 'pagado', 'cancelado']),
  comercio_nombre: z.string(),
  monto_cop: Entero.pipe(z.number().min(1)),
});

interface AvisoDueno {
  solicitudId: string;
  duenoId: string;
  llaveId: string;
  inicioMs: number;
  /** Chat al que se puede escribir; `null` si la llave ya no está vinculada a ese chat. */
  chat: number | null;
  montoCop: number;
  comercio: string;
}

/** Solicitudes pendientes de 5 minutos a 1 hora sin aviso, de espacios vivos y con intento que sigue su curso. */
async function leerAvisos(deps: DepsBarrido, ahora: Date, soloDuenos: readonly string[] | undefined): Promise<AvisoDueno[]> {
  const log = deps.log ?? ((m: string) => console.error(m));
  const db = deps.db;
  const desde = new Date(ahora.getTime() - MAX_EDAD_AVISO_S * 1000).toISOString();
  const hasta = new Date(ahora.getTime() - ESPERA_DUENO_S * 1000).toISOString();

  let q = db
    .from('solicitudes_excepcion')
    .select('id, dueno_id, llave_id, intento_id, creado_en')
    .eq('estado', 'pendiente')
    .is('aviso_espera_en', null)
    .gte('creado_en', desde)
    .lte('creado_en', hasta);
  if (soloDuenos !== undefined) q = q.in('dueno_id', [...soloDuenos]);
  const rS = await q.order('creado_en', { ascending: false }).limit(FILAS_POR_CONSULTA);
  if (rS.error) falloLectura('las solicitudes pendientes', rS.error, log);
  const solicitudes = filasValidas(SolicitudAvisoZ, rS.data, 'solicitudes_excepcion', log);
  if (solicitudes.length === 0) return [];

  const duenos = [...new Set(solicitudes.map((s) => s.dueno_id))];
  const idsLlave = [...new Set(solicitudes.map((s) => s.llave_id))];
  const idsIntento = [...new Set(solicitudes.map((s) => s.intento_id))];
  const [rI, rE, rL, rV] = await Promise.all([
    db.from('intentos_pago').select('id, estado, comercio_nombre, monto_cop').in('id', idsIntento),
    db.from('espacios').select('dueno_id, expira_en').in('dueno_id', duenos),
    db.from('llaves').select('id, dueno_id, telegram_chat_id, estado').in('id', idsLlave),
    db.from('auditoria').select('llave_id, creado_en').eq('evento', 'llave_vinculada').in('llave_id', idsLlave),
  ]);
  if (rI.error) falloLectura('los intentos de las solicitudes', rI.error, log);
  if (rE.error) falloLectura('los espacios', rE.error, log);
  if (rL.error) falloLectura('las llaves', rL.error, log);
  if (rV.error) falloLectura('los vínculos', rV.error, log);

  const intentos = new Map(filasValidas(IntentoAvisoZ, rI.data, 'intentos_pago', log).map((i) => [i.id, i]));
  const espaciosVivos = new Set(
    filasValidas(EspacioZ, rE.data, 'espacios', log)
      .filter((e) => ms(e.expira_en) > ahora.getTime())
      .map((e) => e.dueno_id),
  );
  const llaves = new Map(filasValidas(LlaveZ, rL.data, 'llaves', log).map((l) => [l.id, l]));
  const ultimoVinculo = new Map<string, number>();
  for (const v of filasValidas(VinculoZ, rV.data, 'auditoria', log)) {
    ultimoVinculo.set(v.llave_id, Math.max(ultimoVinculo.get(v.llave_id) ?? 0, ms(v.creado_en)));
  }

  const avisos: AvisoDueno[] = [];
  for (const s of solicitudes) {
    if (!espaciosVivos.has(s.dueno_id)) continue;
    const intento = intentos.get(s.intento_id);
    // Sin intento, o ya pagado o cancelado: "sigue en espera" sería falso.
    if (intento === undefined || intento.estado === 'pagado' || intento.estado === 'cancelado') continue;
    const inicioMs = ms(s.creado_en);
    if (!debeAvisarDueno((ahora.getTime() - inicioMs) / 1000)) continue;
    const llave = llaves.get(s.llave_id);
    // Mismo chat de la llave hoy, mismo dueño, sin revinculación posterior a la solicitud.
    const vinculada =
      llave !== undefined &&
      llave.dueno_id === s.dueno_id &&
      llave.telegram_chat_id !== null &&
      (ultimoVinculo.get(s.llave_id) ?? 0) <= inicioMs;
    avisos.push({
      solicitudId: s.id,
      duenoId: s.dueno_id,
      llaveId: s.llave_id,
      inicioMs,
      chat: vinculada ? llave.telegram_chat_id : null,
      montoCop: intento.monto_cop,
      comercio: intento.comercio_nombre,
    });
  }
  return avisos;
}

// ---------------------------------------------------------------------------
// Acciones
// ---------------------------------------------------------------------------

interface Contexto {
  deps: DepsBarrido;
  ahoraIso: string;
  log: (m: string) => void;
  nombres: Map<string, string>;
}

async function nombreDueno(cx: Contexto, duenoId: string): Promise<string> {
  const guardado = cx.nombres.get(duenoId);
  if (guardado !== undefined) return guardado;
  const nombre = (await nombreDeDueno(cx.deps.db, duenoId)) ?? DUENO_DESCONOCIDO;
  cx.nombres.set(duenoId, nombre);
  return nombre;
}

async function auditar(cx: Contexto, e: Espera, evento: 'espera_recordatorio' | 'espera_cierre', enviado: boolean) {
  await registrar(
    { duenoId: e.duenoId, llaveId: e.llaveId, actor: 'sistema', evento, datos: { tipo: e.tipo, enviado } },
    { cliente: () => cx.deps.db, log: cx.log },
  );
}

/** Reclama el recordatorio en la base. `true` solo para quien gana. */
async function reclamarRecordatorio(cx: Contexto, e: Espera): Promise<boolean> {
  const db = cx.deps.db;
  if (e.intento) {
    const { data, error } = await db
      .from('intentos_pago')
      .update({ recordado_en: cx.ahoraIso })
      .eq('id', e.intento.id)
      .eq('estado', e.intento.estado)
      .is('recordado_en', null)
      .select('id');
    if (error) throw new ErrorBarrido(`reclamo de recordatorio: ${error.code ?? 'sin código'}`);
    return (data ?? []).length > 0;
  }
  if (e.conversacion) {
    const c = e.conversacion;
    const { data, error } = await db
      .from('conversaciones')
      .update({ recordado_en: cx.ahoraIso })
      .eq('chat_id', c.chat_id)
      .eq('estado', c.estado)
      .eq('creado_en', c.creado_en)
      .is('recordado_en', null)
      .gt('expira_en', cx.ahoraIso)
      .select('chat_id');
    if (error) throw new ErrorBarrido(`reclamo de recordatorio: ${error.code ?? 'sin código'}`);
    return (data ?? []).length > 0;
  }
  return false;
}

/**
 * S-166: con el interruptor encendido y un enlace de verificación entregado, la
 * propuesta ya no tiene Pagar: el mensaje del enlace tiene "Confirmar que soy
 * yo" (si sigue vigente) y "Pedir otro enlace" (sirve también si venció).
 * Apagado no lee nada. Un fallo de lectura deja el texto de siempre.
 */
async function enlaceDe(cx: Contexto, intentoId: string): Promise<EstadoEnlace> {
  if (!verificacionActiva()) return 'ninguno';
  try {
    return await estadoEnlace(cx.deps.db, intentoId, new Date(cx.ahoraIso));
  } catch (e) {
    cx.log(`[esperas] no se leyó el enlace de verificación: ${e instanceof Error ? e.name : 'error'}`);
    return 'ninguno';
  }
}

async function textoRecordatorio(cx: Contexto, e: Espera): Promise<string> {
  switch (e.tipo) {
    case 'propuesta': {
      const i = e.intento;
      if (!i) throw new ErrorBarrido('espera sin intento');
      const p = { montoCop: i.monto_cop, comercio: i.comercio_nombre, montoEscrito: MontoEscritoZ.safeParse(i.decision).success };
      const enlace = await enlaceDe(cx, i.id);
      if (enlace === 'vigente') return recordatorioPropuestaConEnlace(p);
      return enlace === 'vencido' ? recordatorioPropuestaConEnlaceVencido(p) : recordatorioPropuesta(p);
    }
    case 'aprobado': {
      const i = e.intento;
      if (!i) throw new ErrorBarrido('espera sin intento');
      const p = { dueno: await nombreDueno(cx, e.duenoId), montoCop: i.monto_cop, comercio: i.comercio_nombre };
      const enlace = await enlaceDe(cx, i.id);
      if (enlace === 'vigente') return recordatorioAprobadoConEnlace(p);
      return enlace === 'vencido' ? recordatorioAprobadoConEnlaceVencido(p) : recordatorioAprobado(p);
    }
    case 'valor':
      return RECORDATORIO_VALOR;
    case 'motivo':
      return recordatorioMotivo(await nombreDueno(cx, e.duenoId));
  }
}

/** `true` si Telegram aceptó el recordatorio. */
async function recordar(cx: Contexto, e: Espera): Promise<boolean> {
  if (!(await reclamarRecordatorio(cx, e))) return false;
  let enviado = false;
  if (e.chat !== null) {
    enviado = (await cx.deps.telegram.enviar(e.chat, await textoRecordatorio(cx, e))) !== null;
  }
  await auditar(cx, e, 'espera_recordatorio', enviado);
  return enviado;
}

/** `true` si esta llamada cerró la espera. */
async function cerrar(cx: Contexto, e: Espera, silencio: boolean): Promise<boolean> {
  const db = cx.deps.db;
  if (e.tipo === 'aprobado') return false; // la aprobación del dueño no se tira por tiempo

  if (e.tipo === 'propuesta') {
    const i = e.intento;
    if (!i) return false;
    // El mismo paso que el botón Cancelar: si ya se pagó o se canceló, no actualiza y no se hace nada.
    const cancelado = await actualizarIntento(db, i.id, { estado: 'cancelado' }, ['propuesto']);
    if (!cancelado) return false;
    const marca = await db
      .from('intentos_pago')
      .update({ cerrado_por_espera_en: cx.ahoraIso })
      .eq('id', i.id)
      .is('cerrado_por_espera_en', null);
    if (marca.error) cx.log(`[esperas] no se marcó el cierre del intento: ${marca.error.code ?? 'sin código'}`);
    let enviado = false;
    if (e.chat !== null && !silencio) {
      enviado = (await cx.deps.telegram.enviar(e.chat, CIERRE_PAGO)) !== null;
      if (cancelado.telegram_message_id !== null) {
        await cx.deps.telegram.editar(e.chat, cancelado.telegram_message_id, PROPUESTA_CERRADA);
      }
    }
    await auditar(cx, e, 'espera_cierre', enviado);
    return true;
  }

  const c = e.conversacion;
  if (!c) return false;
  if (e.intentoMotivo !== undefined) {
    // Justo antes de borrar: si la solicitud se creó mientras tanto, no se cierra.
    const { data, error } = await db.from('solicitudes_excepcion').select('id').eq('intento_id', e.intentoMotivo).limit(1);
    if (error) throw new ErrorBarrido(`lectura de la solicitud: ${error.code ?? 'sin código'}`);
    if ((data ?? []).length > 0) return false;
  }
  const { data, error } = await db
    .from('conversaciones')
    .delete()
    .eq('chat_id', c.chat_id)
    .eq('estado', c.estado)
    .eq('creado_en', c.creado_en)
    .select('chat_id');
  if (error) throw new ErrorBarrido(`cierre de la conversación: ${error.code ?? 'sin código'}`);
  if ((data ?? []).length === 0) return false; // la persona respondió o otro barrido ganó
  let enviado = false;
  let avisar = e.chat !== null && !silencio;
  if (avisar && e.intentoMotivo !== undefined) {
    // Releer: si la solicitud se creó en la carrera, no se dice "no le envié la solicitud".
    const otra = await db.from('solicitudes_excepcion').select('id').eq('intento_id', e.intentoMotivo).limit(1);
    if (otra.error || (otra.data ?? []).length > 0) avisar = false;
  }
  if (avisar && e.chat !== null) {
    const texto = e.tipo === 'valor' ? CIERRE_PAGO : cierreMotivo(await nombreDueno(cx, e.duenoId));
    enviado = (await cx.deps.telegram.enviar(e.chat, texto)) !== null;
  }
  await auditar(cx, e, 'espera_cierre', enviado);
  return true;
}

/**
 * Aviso de que el dueño todavía no responde (S-146). `true` si Telegram lo aceptó.
 * No toca la solicitud más que para la marca ni el intento.
 */
async function avisarDueno(cx: Contexto, a: AvisoDueno): Promise<boolean> {
  const db = cx.deps.db;
  // Reclamo atómico: solo quien recibe la fila envía; si el dueño ya respondió, no devuelve nada.
  const { data, error } = await db
    .from('solicitudes_excepcion')
    .update({ aviso_espera_en: cx.ahoraIso })
    .eq('id', a.solicitudId)
    .eq('estado', 'pendiente')
    .is('aviso_espera_en', null)
    .select('id');
  if (error) throw new ErrorBarrido(`reclamo del aviso del dueño: ${error.code ?? 'sin código'}`);
  if ((data ?? []).length === 0) return false;
  let enviado = false;
  if (a.chat !== null) {
    const dueno = await nombreDueno(cx, a.duenoId);
    enviado = (await cx.deps.telegram.enviar(a.chat, avisoEsperaDueno({ dueno, montoCop: a.montoCop, comercio: a.comercio }))) !== null;
  }
  await registrar(
    { duenoId: a.duenoId, llaveId: a.llaveId, actor: 'sistema', evento: 'espera_dueno_aviso', datos: { enviado } },
    { cliente: () => cx.deps.db, log: cx.log },
  );
  return enviado;
}

/**
 * Un barrido. Lanza `ErrorBarrido` solo si no pudo leer las esperas; un fallo
 * en una espera se registra (sin datos) y el barrido sigue con las demás.
 */
export async function barrerEsperas(deps: DepsBarrido, opciones: OpcionesBarrido = {}): Promise<ResultadoBarrido> {
  const limite = z.number().int().min(1).max(MAX_ESPERAS_POR_BARRIDO).catch(MAX_ESPERAS_POR_BARRIDO).parse(opciones.limite ?? MAX_ESPERAS_POR_BARRIDO);
  const soloDuenos = opciones.soloDuenos === undefined ? undefined : z.array(Uuid).parse(opciones.soloDuenos);
  const ahora = deps.ahora();
  const log = deps.log ?? ((m: string) => console.error(m));
  const cx: Contexto = { deps, ahoraIso: ahora.toISOString(), log, nombres: new Map() };

  const cronometro = deps.cronometro ?? Date.now;
  const comienzo = cronometro();
  type Tarea = { inicioMs: number } & ({ esperaOAviso: 'espera'; e: Espera; accion: Accion } | { esperaOAviso: 'aviso'; a: AvisoDueno });
  const esperas: Tarea[] = (await leerEsperas(deps, ahora, soloDuenos)).flatMap((e): Tarea[] => {
    const accion = accionDe(e.tipo, (ahora.getTime() - e.inicioMs) / 1000, e.recordado, e.congelada);
    return accion === null ? [] : [{ inicioMs: e.inicioMs, esperaOAviso: 'espera', e, accion }];
  });
  const avisos: Tarea[] = (await leerAvisos(deps, ahora, soloDuenos)).map((a) => ({ inicioMs: a.inicioMs, esperaOAviso: 'aviso', a }));
  const pendientes = [...esperas, ...avisos].sort((x, y) => x.inicioMs - y.inicioMs).slice(0, limite);

  const resultado: ResultadoBarrido = { recordatorios: 0, cierres: 0, avisos: 0 };
  for (const t of pendientes) {
    if (cronometro() - comienzo > PRESUPUESTO_MS) {
      log('[esperas] presupuesto de tiempo agotado; lo pendiente queda para el próximo barrido');
      break;
    }
    try {
      if (t.esperaOAviso === 'aviso') {
        if (await avisarDueno(cx, t.a)) resultado.avisos += 1;
      } else if (t.accion === 'recordatorio') {
        if (await recordar(cx, t.e)) resultado.recordatorios += 1;
      } else if (await cerrar(cx, t.e, t.accion === 'cierre_silencioso')) {
        resultado.cierres += 1;
      }
    } catch (err) {
      log(`[esperas] falló ${t.esperaOAviso === 'aviso' ? 'aviso del dueño' : t.accion}: ${err instanceof Error ? err.name : 'error'}`);
    }
  }
  return resultado;
}
