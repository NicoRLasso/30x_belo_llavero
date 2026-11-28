/**
 * Emisión del enlace de verificación simulada (S-166).
 *
 * Con el interruptor encendido, tocar Pagar llega aquí en vez de a
 * `confirmarPago`: se manda un mensaje NUEVO con, en la fila 1, un botón que
 * abre `${APP_URL}/verificar#<token>` y, en la fila 2, "Pedir otro enlace" (el
 * mismo callback `pagar:` que lo emitió, para cuando vence o se pierde) y
 * Cancelar (`cancelar:<intentoId>`). Se quita el teclado del mensaje tocado (la
 * propuesta o el enlace anterior) y el de los enlaces reemplazados: así no
 * quedan botones viejos. Dos toques en menos de `VENTANA_DOBLE_TOQUE_S` emiten
 * uno solo. Este módulo NO paga ni importa el pago ni el
 * gateway de Belo (lo comprueba `src/seguridad/estructura.test.ts`); el canje
 * es S-167.
 *
 * - El intento se resuelve por su id Y por la llave del chat que tocó el botón.
 * - El token va en el fragmento (`#`): el navegador no lo manda al servidor.
 * - Nunca registra el token, su hash ni la URL. Nunca lanza.
 * - `APP_URL` se lee dentro de la función, no al cargar el módulo.
 */
import 'server-only';
import { z } from 'zod';
import { registrar } from '@/datos/auditoria';
import { intentoPorId, nombreDeDueno } from '@/datos/intentos';
import { datosBoton, PREFIJOS_CALLBACK, type ContextoBot, type DepsBot } from '@/telegram/contexto';
import {
  mensajeLlaveCongelada,
  MENSAJE_BOTON_INVALIDO,
  MENSAJE_PAGO_FALLIDO,
  MENSAJE_YA_PAGADO,
} from '@/telegram/plantillas/pago';
import {
  MENSAJE_ENLACE_REEMPLAZADO,
  mensajeVerificacion,
  TEXTO_BOTON_CANCELAR_ENLACE,
  TEXTO_BOTON_OTRO_ENLACE,
  TEXTO_BOTON_VERIFICAR,
} from '@/telegram/plantillas/verificacion';
import { cedeAOtroEnlace, crearEnlace, guardarMensajeDeEnlace, hayEnlaceRecien } from './tokens';

const ESTADOS_EMITIBLES = ['propuesto', 'aprobado_excepcion'] as const;

function log(mensaje: string): void {
  console.error(mensaje);
}

/** `APP_URL` con forma de origen (`esquema://host[:puerto]`), sin ruta, consulta ni usuario. */
const AppUrl = z
  .string()
  .trim()
  .transform((s) => s.replace(/\/+$/, ''))
  .pipe(z.url())
  .transform((s) => new URL(s))
  .refine((u) => u.username === '' && u.password === '' && u.pathname === '/' && u.search === '' && u.hash === '');

/**
 * Origen de la app para el enlace: `https://<host>`, o `http://localhost` fuera
 * de producción. `null` si `APP_URL` falta o no sirve. Lee el entorno al llamarse.
 */
export function origenApp(): string | null {
  const r = AppUrl.safeParse(process.env.APP_URL ?? '');
  if (!r.success) return null;
  const u = r.data;
  const local = u.protocol === 'http:' && u.hostname === 'localhost' && process.env.NODE_ENV !== 'production';
  return u.protocol === 'https:' || local ? u.origin : null;
}

export async function emitirEnlace(
  ctx: ContextoBot,
  intentoId: string,
  deps: DepsBot,
  sufijo: string | null,
): Promise<void> {
  try {
    await emitir(ctx, intentoId, deps, sufijo);
  } catch (e) {
    log(`[verificacion] fallo inesperado al emitir: ${e instanceof Error ? e.name : 'error'}`);
    try {
      await deps.telegram.enviar(ctx.chatId, MENSAJE_PAGO_FALLIDO);
    } catch {
      // Sin más que hacer: el error ya quedó en el log.
    }
  }
}

/** Quita el teclado de un mensaje del chat. Tolerante: un fallo se registra (solo el nombre) y se sigue. */
async function quitarTeclado(ctx: ContextoBot, deps: DepsBot, messageId: number, que: string): Promise<void> {
  try {
    const ok = deps.telegram.quitarTeclado ? await deps.telegram.quitarTeclado(ctx.chatId, messageId) : false;
    if (!ok) log(`[verificacion] no se quitó el teclado ${que}; el flujo sigue`);
  } catch (e) {
    log(`[verificacion] no se quitó el teclado ${que} (${e instanceof Error ? e.name : 'error'}); el flujo sigue`);
  }
}

/**
 * Fix S-166: el mensaje de un enlace reemplazado pasa a un texto corto, sin
 * teclado, para no dejar dos mensajes iguales seguidos. Se llama DESPUÉS de
 * quitarle el teclado: si editar el texto falla, al menos ya quedó sin botones.
 * Tolerante: un fallo se registra (solo el nombre) y se sigue.
 */
async function retirarTexto(ctx: ContextoBot, deps: DepsBot, messageId: number): Promise<void> {
  try {
    const ok = await deps.telegram.editar(ctx.chatId, messageId, MENSAJE_ENLACE_REEMPLAZADO);
    if (!ok) log('[verificacion] no se cambió el texto del enlace reemplazado; el flujo sigue');
  } catch (e) {
    log(`[verificacion] no se cambió el texto del enlace reemplazado (${e instanceof Error ? e.name : 'error'}); el flujo sigue`);
  }
}

/**
 * Deja sin botones el mensaje tocado (la propuesta, o el enlace anterior si se
 * tocó "Pedir otro enlace") y los mensajes de los enlaces reemplazados, salvo
 * el del enlace nuevo; a los de enlaces reemplazados además les cambia el
 * texto. Cada mensaje, una vez. `mensajeEnlace` `null`: no hay enlace nuevo
 * (este toque cedió ante otro simultáneo) y el mensaje tocado lo atiende el otro.
 */
async function quitarTecladosViejos(
  ctx: ContextoBot,
  deps: DepsBot,
  mensajeEnlace: number | null,
  reemplazados: readonly number[],
): Promise<void> {
  const hechos = new Set<number>(mensajeEnlace === null ? [] : [mensajeEnlace]);
  const deEnlace = new Set<number>(reemplazados);
  const origen = ctx.mensaje?.message_id;
  if (mensajeEnlace !== null && origen !== undefined && !hechos.has(origen)) {
    hechos.add(origen);
    await quitarTeclado(ctx, deps, origen, 'de la propuesta');
    if (deEnlace.has(origen)) await retirarTexto(ctx, deps, origen);
  }
  for (const m of reemplazados) {
    if (hechos.has(m)) continue;
    hechos.add(m);
    await quitarTeclado(ctx, deps, m, 'del enlace reemplazado');
    await retirarTexto(ctx, deps, m);
  }
}

async function emitir(ctx: ContextoBot, intentoId: string, deps: DepsBot, sufijo: string | null): Promise<void> {
  const avisar = async (texto: string): Promise<void> => {
    await deps.telegram.enviar(ctx.chatId, texto);
  };

  // 1. Intento por id y por la llave del chat.
  const llave = ctx.llave;
  if (!llave || llave.telegram_chat_id !== ctx.chatId) return avisar(MENSAJE_BOTON_INVALIDO);
  const intento = await intentoPorId(deps.db, intentoId, llave.id);
  if (!intento || intento.llave_id !== llave.id || intento.dueno_id !== llave.dueno_id) {
    return avisar(MENSAJE_BOTON_INVALIDO);
  }

  // 2. Estado del intento y de la llave.
  if (intento.estado === 'pagado') return avisar(MENSAJE_YA_PAGADO);
  if (!ESTADOS_EMITIBLES.some((e) => e === intento.estado)) return avisar(MENSAJE_BOTON_INVALIDO);
  if (llave.estado === 'congelada') {
    const dueno = (await nombreDeDueno(deps.db, llave.dueno_id)) ?? 'quien te dio la llave';
    return avisar(mensajeLlaveCongelada(dueno));
  }

  // Sin una URL válida no hay página: no se emite (y con el interruptor encendido nunca se paga sin ella).
  const origen = origenApp();
  if (origen === null) {
    log('[verificacion] APP_URL falta o no es https: no se emite el enlace');
    return avisar(MENSAJE_PAGO_FALLIDO);
  }

  // Doble toque a Pagar: si ya hay un enlace recién emitido de este intento, no
  // se emite otro (el callback ya se respondió; no se manda ningún mensaje).
  if (await hayEnlaceRecien(deps.db, intento.id, deps.ahora(), ctx.mensaje?.message_id ?? null)) {
    log('[verificacion] enlace recién emitido para este intento: no se emite otro');
    return;
  }

  // 3 y 4. Reemplaza los anteriores (salvo los que están en canje) e inserta.
  const { id, token, mensajesReemplazados } = await crearEnlace(deps.db, {
    duenoId: intento.dueno_id,
    llaveId: intento.llave_id,
    intentoId: intento.id,
    chatId: ctx.chatId,
    sufijo,
    ahora: deps.ahora(),
  });

  // Doble toque en paralelo: si otro toque simultáneo creó un enlace anterior
  // (o reemplazó este), gana el otro y este no manda mensaje.
  if (await cedeAOtroEnlace(deps.db, id, intento.id, deps.ahora())) {
    log('[verificacion] otro toque simultáneo ya emite el enlace de este intento: no se emite otro');
    await quitarTecladosViejos(ctx, deps, null, mensajesReemplazados);
    return;
  }

  // 5. Mensaje nuevo. Fila 1: el botón del enlace. Fila 2: "Pedir otro enlace"
  // (el mismo `pagar:` que lo emitió, con su cotización si la traía) y Cancelar.
  const pedirOtro = datosBoton(PREFIJOS_CALLBACK.pagar, sufijo === null ? intento.id : `${intento.id}:${sufijo}`);
  const enviado = await deps.telegram.enviar(
    ctx.chatId,
    mensajeVerificacion(intento.monto_cop, intento.comercio_nombre),
    [
      [{ texto: TEXTO_BOTON_VERIFICAR, url: `${origen}/verificar#${token}` }],
      [
        { texto: TEXTO_BOTON_OTRO_ENLACE, datos: pedirOtro },
        { texto: TEXTO_BOTON_CANCELAR_ENLACE, datos: datosBoton(PREFIJOS_CALLBACK.cancelar, intento.id) },
      ],
    ],
  );
  if (!enviado) {
    // La persona no recibió el enlace: se le avisa y no se audita como emitido.
    // El mensaje tocado conserva sus botones para pedir otro (la fila sin
    // mensaje no cuenta como doble toque: reintentar emite de nuevo).
    log('[verificacion] Telegram no aceptó el mensaje del enlace');
    return avisar(MENSAJE_PAGO_FALLIDO);
  }
  // El control queda en el mensaje del enlace nuevo: los anteriores pierden sus botones.
  await quitarTecladosViejos(ctx, deps, enviado.messageId, mensajesReemplazados);
  // Si otro toque simultáneo ya reemplazó este enlace, su mensaje tampoco queda con botones.
  if (await guardarMensajeDeEnlace(deps.db, id, enviado.messageId)) {
    await quitarTeclado(ctx, deps, enviado.messageId, 'del enlace reemplazado');
  }

  // 6. Auditoría sin token, hash ni URL.
  await registrar(
    {
      duenoId: intento.dueno_id,
      llaveId: intento.llave_id,
      actor: 'persona',
      evento: 'verificacion_emitida',
      datos: { intentoId: intento.id },
    },
    { cliente: () => deps.db, log },
  );
}
