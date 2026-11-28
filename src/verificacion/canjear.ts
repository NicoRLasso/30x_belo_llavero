/**
 * Canje del enlace de verificación simulada (S-167).
 *
 * `consultarEnlace` (solo lectura) y `confirmarEnlace` (paga UNA vez invocando
 * `confirmarPago` de `src/pagos/confirmar.ts`, el único punto que paga). Solo
 * lo importan las rutas `/api/verificacion/estado` y `/api/verificacion/confirmar`
 * (lo comprueba `src/seguridad/estructura.test.ts`).
 *
 * - El token es la autorización: formato exacto, se busca por su sha256 y
 *   nunca se registra (ni él ni su hash). Llave, intento, chat y monto salen
 *   de la fila y de la base, nunca de la petición.
 * - Un token mal formado, inexistente, reemplazado o de otro espacio responde
 *   `invalido` con la misma forma y sin ningún dato del intento.
 * - Reserva atómica (`en_uso_hasta`) en una sola sentencia condicional: solo
 *   quien reserva sigue. Si hay otro enlace del mismo intento en canje, no se
 *   paga (responde `error`; se puede reintentar).
 * - El resultado se deduce leyendo el intento antes y después de `confirmarPago`,
 *   sin tocar su lógica (todas las reglas las decide `confirmarPago` sobre estado fresco).
 * - Nunca lanza. Con el interruptor apagado responde `desactivado` sin leer nada.
 */
import 'server-only';
import { z } from 'zod';
import type { ClienteAdmin } from '@/datos/admin';
import { registrar } from '@/datos/auditoria';
import { intentoPorId, nombreDeDueno, type Intento } from '@/datos/intentos';
import { llavePorId, type Llave } from '@/datos/llaves';
import { confirmarPago, sufijoDeSwap, type DepsConfirmar } from '@/pagos/confirmar';
import type { Boton } from '@/telegram/cliente';
import { PREFIJOS_CALLBACK, type TelegramTolerante } from '@/telegram/contexto';
import { nombreComercioVisible } from '@/telegram/plantillas/comercio';
import type { RespuestaConfirmar, RespuestaEstado } from './contrato';
import { verificacionActiva } from './interruptor';
import { FORMATO_TOKEN, hashDeToken } from './tokens';

/** Duración de la reserva del canje: cubre una confirmación completa contra la base remota (la ruta tiene `maxDuration = 60`). */
export const RESERVA_S = 60;

const ESTADOS_PAGABLES = ['propuesto', 'aprobado_excepcion'] as const;
const esPagable = (i: Intento): boolean => ESTADOS_PAGABLES.some((e) => e === i.estado);

export type DepsCanje = DepsConfirmar;
type Db = Pick<ClienteAdmin, 'from'>;

class ErrorCanje extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'ErrorCanje';
  }
}

function log(mensaje: string): void {
  console.error(mensaje);
}

function falloBase(que: string, error: { code?: string | null }): never {
  log(`[verificacion] error de base al ${que}: ${error.code ?? 'sin código'}`);
  throw new ErrorCanje('No se pudo acceder al enlace de verificación.');
}

const Uuid = z.uuid();
const Entero = z
  .union([z.number(), z.string().regex(/^-?\d+$/)])
  .transform(Number)
  .pipe(z.number().int().refine(Number.isSafeInteger));
const Fecha = z.string().refine((s) => !Number.isNaN(Date.parse(s)));

const EsquemaFila = z.object({
  id: Uuid,
  dueno_id: Uuid,
  llave_id: Uuid,
  intento_id: Uuid,
  chat_id: Entero,
  sufijo: z.string().regex(/^[0-9a-f]{8}$/).nullable(),
  telegram_message_id: Entero.nullable(),
  expira_en: Fecha,
  usado_en: Fecha.nullable(),
  en_uso_hasta: Fecha.nullable(),
  resultado: z.string().nullable(),
});
type Fila = z.infer<typeof EsquemaFila>;

const INVALIDO = { estado: 'invalido' } as const;
const DESACTIVADO = { estado: 'desactivado' } as const;

async function filaPorToken(db: Db, token: unknown): Promise<Fila | null> {
  if (typeof token !== 'string' || !FORMATO_TOKEN.test(token)) return null;
  const { data, error } = await db
    .from('verificaciones_pago')
    .select('*')
    .eq('token_hash', hashDeToken(token))
    .maybeSingle();
  if (error) falloBase('leer el enlace', error);
  if (!data) return null;
  const r = EsquemaFila.safeParse(data);
  if (!r.success) {
    log('[verificacion] fila de enlace inválida');
    return null;
  }
  return r.data;
}

async function espacioVigente(db: Db, duenoId: string, ahora: Date): Promise<boolean> {
  const { data, error } = await db.from('espacios').select('expira_en').eq('dueno_id', duenoId).maybeSingle();
  if (error) falloBase('leer el espacio', error);
  const r = z.object({ expira_en: Fecha }).safeParse(data);
  return r.success && Date.parse(r.data.expira_en) > ahora.getTime();
}

/**
 * Pertenencia completa: espacio vigente, llave fresca del mismo dueño y todavía
 * en el chat al que se mandó el enlace, e intento de esa llave y ese dueño.
 */
async function pertenencia(deps: DepsCanje, fila: Fila, ahora: Date): Promise<{ llave: Llave; intento: Intento } | null> {
  if (!(await espacioVigente(deps.db, fila.dueno_id, ahora))) return null;
  const llave = await llavePorId(fila.llave_id, { cliente: () => deps.db, log });
  if (!llave || llave.dueno_id !== fila.dueno_id || llave.telegram_chat_id !== fila.chat_id) return null;
  const intento = await intentoPorId(deps.db, fila.intento_id, llave.id);
  if (!intento || intento.llave_id !== fila.llave_id || intento.dueno_id !== fila.dueno_id) return null;
  return { llave, intento };
}

/** Datos visibles del intento para la página. */
const comercioDe = (i: Intento): string => nombreComercioVisible(i.comercio_nombre);

/** `POST /api/verificacion/estado`. Solo lectura: no escribe nada. */
export async function consultarEnlace(token: unknown, deps: DepsCanje): Promise<RespuestaEstado> {
  if (!verificacionActiva()) return DESACTIVADO;
  try {
    const fila = await filaPorToken(deps.db, token);
    if (!fila) return INVALIDO;
    const ahora = deps.ahora();
    const p = await pertenencia(deps, fila, ahora);
    if (!p) return INVALIDO;
    const { intento } = p;
    if (intento.estado === 'pagado') return { estado: 'ya_pagado' };
    if (fila.usado_en !== null) return intento.estado === 'cancelado' ? { estado: 'cancelado' } : INVALIDO;
    if (Date.parse(fila.expira_en) <= ahora.getTime()) return { estado: 'vencido' };
    if (intento.estado === 'cancelado') return { estado: 'cancelado' };
    if (!esPagable(intento)) return INVALIDO;
    const dueno = (await nombreDeDueno(deps.db, fila.dueno_id)) ?? 'quien te dio la llave';
    return {
      estado: 'listo',
      comercio: comercioDe(intento),
      ciudad: nombreComercioVisible(intento.comercio_ciudad),
      montoCop: intento.monto_cop,
      dueno,
      venceEn: new Date(Date.parse(fila.expira_en)).toISOString(),
    };
  } catch (e) {
    log(`[verificacion] fallo al consultar el enlace: ${e instanceof Error ? e.name : 'error'}`);
    return INVALIDO;
  }
}

/**
 * Reserva atómica en UNA sentencia condicional: sin usar, sin vencer y sin
 * otra reserva vigente. `true` solo para quien la toma (filas afectadas = 1).
 */
async function reservar(db: Db, fila: Fila, ahora: Date): Promise<boolean> {
  const ahoraIso = ahora.toISOString();
  const { data, error } = await db
    .from('verificaciones_pago')
    .update({ en_uso_hasta: new Date(ahora.getTime() + RESERVA_S * 1000).toISOString() })
    .eq('id', fila.id)
    .is('usado_en', null)
    .gt('expira_en', ahoraIso)
    .or(`en_uso_hasta.is.null,en_uso_hasta.lt.${ahoraIso}`)
    .select('id');
  if (error) falloBase('reservar el enlace', error);
  return (data ?? []).length === 1;
}

/** Otro enlace del mismo intento está en canje ahora mismo (dos enlaces vigentes por una carrera de toques). */
async function otroEnCanje(db: Db, fila: Fila, ahora: Date): Promise<boolean> {
  const { data, error } = await db
    .from('verificaciones_pago')
    .select('id')
    .eq('intento_id', fila.intento_id)
    .neq('id', fila.id)
    .is('usado_en', null)
    .gt('en_uso_hasta', ahora.toISOString());
  if (error) falloBase('leer los enlaces del intento', error);
  return (data ?? []).length > 0;
}

async function liberar(db: Db, id: string): Promise<void> {
  const { error } = await db.from('verificaciones_pago').update({ en_uso_hasta: null }).eq('id', id);
  if (error) falloBase('liberar el enlace', error);
}

type ResultadoFinal = 'pagado' | 'cancelado' | 'no_permitido';

async function marcarUsado(db: Db, id: string, resultado: ResultadoFinal, ahora: Date): Promise<void> {
  const { error } = await db
    .from('verificaciones_pago')
    .update({ usado_en: ahora.toISOString(), resultado, en_uso_hasta: null })
    .eq('id', id);
  if (error) falloBase('cerrar el enlace', error);
}

/**
 * Guarda en el enlace el sufijo de la cotización vigente: el siguiente Confirmar
 * paga con ella. Por defecto libera la reserva; `mantenerReserva` la conserva
 * (el canje sigue en curso).
 */
async function guardarSufijo(db: Db, id: string, sufijo: string, opc: { mantenerReserva?: boolean } = {}): Promise<void> {
  const cambios = opc.mantenerReserva === true ? { sufijo } : { sufijo, en_uso_hasta: null };
  const { error } = await db.from('verificaciones_pago').update(cambios).eq('id', id);
  if (error) falloBase('guardar la cotización del enlace', error);
}

async function auditar(deps: DepsCanje, fila: Fila, resultado: RespuestaConfirmar['estado']): Promise<void> {
  await registrar(
    {
      duenoId: fila.dueno_id,
      llaveId: fila.llave_id,
      actor: 'persona',
      evento: 'verificacion_confirmada',
      datos: { intentoId: fila.intento_id, resultado },
    },
    { cliente: () => deps.db, log },
  );
}

/**
 * Fix S-167 (prueba real, 28-nov). Un pago que requirió excepción no tiene
 * cotización: `proponer.ts` solo cotiza si está permitido y `resolver.ts`
 * (aprobar "esta vez" o subir el límite) no cotiza. Así, `confirmarPago`
 * (`swap_id === null`) siempre recotizaba en el primer Confirmar y pedía otro.
 * `true` si el intento vino de excepción y nunca tuvo cotización: la que cree
 * `confirmarPago` es la primera, no un cambio sobre una que la persona viera.
 */
function primeraCotizacion(i: Intento): boolean {
  if (i.swap_id !== null) return false;
  const deExcepcion = z.object({ tipo: z.literal('requiere_excepcion') }).safeParse(i.decision).success;
  return i.estado === 'aprobado_excepcion' || deExcepcion;
}

/**
 * Tras el primer `confirmarPago`: quedó una cotización nueva, el intento sigue
 * en el MISMO estado pagable y con el MISMO valor en pesos (el que la página
 * mostró y la persona confirmó).
 */
function esPrimeraCotizacionHecha(antes: Intento, despues: Intento): despues is Intento & { swap_id: string } {
  return (
    despues.swap_id !== null &&
    despues.estado === antes.estado &&
    esPagable(despues) &&
    despues.monto_cop === antes.monto_cop &&
    despues.comercio_llave === antes.comercio_llave
  );
}

/**
 * Telegram que retiene las ediciones con botón `pagar:` (solo las hace la
 * recotización de `confirmarPago`: "Actualicé la cotización… Toca Pagar") y deja
 * pasar todo lo demás. `descartar` las olvida (el reintento paga y el
 * comprobante reemplaza ese mensaje); `soltar` las hace como se habrían hecho,
 * con el mismo respaldo que `mostrar` de `confirmar.ts` (si no se puede editar,
 * se envía). `sufijo` devuelve el de la última cotización retenida (sale del
 * botón `pagar:<intento>:<sufijo>`), o `null`. No toca `confirmar.ts`.
 */
function retenerRecotizacion(
  deps: DepsCanje,
  intentoId: string,
): { deps: DepsCanje; descartar: () => void; soltar: () => Promise<void>; sufijo: () => string | null } {
  const real = deps.telegram;
  type Pendiente = { chatId: number; messageId: number | null; texto: string; botones: Boton[][] | undefined };
  let pendientes: Pendiente[] = [];
  let ultimoSufijo: string | null = null;
  const prefijoPagar = `${PREFIJOS_CALLBACK.pagar}${intentoId}:`;
  const conPagar = (botones: Boton[][] | undefined): boolean =>
    (botones ?? []).flat().some((b) => b.datos?.startsWith(PREFIJOS_CALLBACK.pagar) === true);
  const anotarSufijo = (botones: Boton[][] | undefined): void => {
    for (const b of (botones ?? []).flat()) {
      const s = b.datos?.startsWith(prefijoPagar) === true ? b.datos.slice(prefijoPagar.length) : null;
      if (s !== null && /^[0-9a-f]{8}$/.test(s)) ultimoSufijo = s;
    }
  };
  const telegram: TelegramTolerante = {
    async enviar(chatId, texto, botones) {
      if (!conPagar(botones)) return real.enviar(chatId, texto, botones);
      anotarSufijo(botones);
      pendientes.push({ chatId, messageId: null, texto, botones });
      return { messageId: 0 }; // `confirmarPago` no usa este valor
    },
    async editar(chatId, messageId, texto, botones) {
      if (!conPagar(botones)) return real.editar(chatId, messageId, texto, botones);
      anotarSufijo(botones);
      pendientes.push({ chatId, messageId, texto, botones });
      return true;
    },
    responderCallback: (id, texto) => real.responderCallback(id, texto),
  };
  const quitar = real.quitarTeclado;
  if (quitar) telegram.quitarTeclado = (chatId, messageId) => quitar.call(real, chatId, messageId);
  return {
    deps: { ...deps, telegram },
    descartar: () => {
      pendientes = [];
    },
    soltar: async () => {
      const lista = pendientes;
      pendientes = [];
      for (const p of lista) {
        if (p.messageId !== null && (await real.editar(p.chatId, p.messageId, p.texto, p.botones))) continue;
        await real.enviar(p.chatId, p.texto, p.botones);
      }
    },
    sufijo: () => ultimoSufijo,
  };
}

/** `POST /api/verificacion/confirmar`. Paga a lo sumo una vez, por `confirmarPago`. */
export async function confirmarEnlace(token: unknown, deps: DepsCanje): Promise<RespuestaConfirmar> {
  if (!verificacionActiva()) return DESACTIVADO;
  let reservada: string | null = null;
  let retenido: ReturnType<typeof retenerRecotizacion> | null = null;
  try {
    const fila = await filaPorToken(deps.db, token);
    if (!fila) return INVALIDO;
    const ahora = deps.ahora();

    if (fila.usado_en !== null) {
      const intento = await intentoPorId(deps.db, fila.intento_id, fila.llave_id);
      return intento?.estado === 'pagado' && intento.dueno_id === fila.dueno_id ? { estado: 'ya_pagado' } : INVALIDO;
    }
    if (Date.parse(fila.expira_en) <= ahora.getTime()) return { estado: 'vencido' };

    // Reserva: solo quien la toma sigue (otra apertura está pagando → error).
    if (!(await reservar(deps.db, fila, ahora))) return { estado: 'error' };
    reservada = fila.id;
    if (await otroEnCanje(deps.db, fila, ahora)) {
      await liberar(deps.db, fila.id);
      reservada = null;
      return { estado: 'error' };
    }

    const p = await pertenencia(deps, fila, ahora);
    if (!p) {
      await liberar(deps.db, fila.id);
      reservada = null;
      return INVALIDO;
    }

    // Foto de antes.
    const antes = p.intento;
    const terminar = async (r: RespuestaConfirmar, final: ResultadoFinal | null, sufijo?: string): Promise<RespuestaConfirmar> => {
      if (final !== null) await marcarUsado(deps.db, fila.id, final, ahora);
      else if (sufijo !== undefined) await guardarSufijo(deps.db, fila.id, sufijo);
      else await liberar(deps.db, fila.id);
      reservada = null;
      await auditar(deps, fila, r.estado);
      return r;
    };
    if (antes.estado === 'pagado') return terminar({ estado: 'ya_pagado' }, 'pagado');
    if (antes.estado === 'cancelado') return terminar({ estado: 'cancelado' }, 'cancelado');
    if (!esPagable(antes)) return terminar(INVALIDO, null);

    const origen = {
      chatId: fila.chat_id,
      llave: p.llave,
      mensaje: fila.telegram_message_id !== null ? { message_id: fila.telegram_message_id } : null,
    };
    // Primera cotización de un pago que vino de excepción: se retiene el aviso
    // "Toca Pagar" del chat por si el reintento de abajo lo vuelve innecesario.
    // Si algo lanza antes de decidir, el `catch` lo entrega (ver abajo).
    retenido = primeraCotizacion(antes) ? retenerRecotizacion(deps, fila.intento_id) : null;
    let sufijo = fila.sufijo;
    let reintentando = false;
    let despues: Intento | null = null;
    // A lo sumo dos vueltas: la segunda solo tras la primera cotización de un pago de excepción.
    for (let vuelta = 1; vuelta <= 2; vuelta++) {
      await confirmarPago(origen, fila.intento_id, retenido !== null && !reintentando ? retenido.deps : deps, sufijo);
      if (retenido !== null && reintentando) {
        // El reintento terminó (pagó o dejó su propio aviso): el "Toca Pagar"
        // retenido ya no hace falta, pase lo que pase después.
        retenido.descartar();
        retenido = null;
      } else if (retenido !== null) {
        // Hay cotización nueva: queda en el enlace, así un Confirmar posterior
        // paga con ella aunque algo falle de aquí en adelante. La reserva sigue.
        const nuevo = retenido.sufijo();
        if (nuevo !== null && nuevo !== fila.sufijo) await guardarSufijo(deps.db, fila.id, nuevo, { mantenerReserva: true });
      }
      // Foto de después: el resultado se deduce comparando.
      despues = await intentoPorId(deps.db, fila.intento_id, p.llave.id);
      if (vuelta === 1 && retenido !== null && despues !== null && esPrimeraCotizacionHecha(antes, despues)) {
        // La persona ya confirmó en la página ese mismo valor en pesos y no
        // había visto otra cotización: se paga con la que se acaba de crear,
        // en el mismo canje y UNA sola vez más (misma clave de idempotencia).
        reintentando = true;
        sufijo = sufijoDeSwap(despues.swap_id);
        continue;
      }
      break;
    }
    if (retenido !== null) {
      const r = retenido;
      retenido = null;
      await r.soltar();
    }
    if (despues?.estado === 'pagado') {
      return terminar({ estado: 'pagado', comercio: comercioDe(despues), montoCop: despues.monto_cop }, 'pagado');
    }
    if (despues?.estado === 'cancelado') return terminar({ estado: 'no_permitido' }, 'no_permitido');
    if (despues && esPagable(despues) && despues.swap_id !== null && despues.swap_id !== antes.swap_id) {
      return terminar(
        { estado: 'recotizado', comercio: comercioDe(despues), montoCop: despues.monto_cop },
        null,
        sufijoDeSwap(despues.swap_id),
      );
    }
    return terminar({ estado: 'error' }, null);
  } catch (e) {
    log(`[verificacion] fallo al confirmar el enlace: ${e instanceof Error ? e.name : 'error'}`);
    if (reservada !== null) {
      try {
        await liberar(deps.db, reservada);
      } catch {
        // La reserva vence sola a los RESERVA_S segundos.
      }
    }
    // Salida anómala con el aviso "Toca Pagar" todavía retenido: se entrega
    // (una sola vez: `soltar` vacía la lista antes de enviar) para que la
    // persona tenga el botón en Telegram. Nunca si el reintento ya terminó.
    if (retenido !== null) {
      const r = retenido;
      retenido = null;
      try {
        await r.soltar();
      } catch (s) {
        log(`[verificacion] no se pudo entregar el aviso retenido: ${s instanceof Error ? s.name : 'error'}`);
      }
    }
    return { estado: 'error' };
  }
}
