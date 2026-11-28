/**
 * Enrutador del bot (S-112): reparte cada update a su manejador, en este orden:
 *   1. `/start…` → start
 *   2. chat sin llave → mensaje fijo; ningún otro manejador ni la IA
 *   3. `callback_query` por prefijo (`pagar:`/`cancelar:`, `permiso:`, `menu:`); otro → solo responderCallback
 *   4. foto (la mayor) o documento `image/*` → foto#manejarImagen
 *   5. comando (`/ayuda`, `/cupo`, `/pagos`, `/menu`) o ayuda corta → respuesta fija (S-134);
 *      va antes de la conversación para que no se tome como valor ni como motivo
 *   6. texto con forma de QR → foto#manejarCodigo
 *   7. conversación `esperando_monto` → monto; `esperando_motivo` → motivo
 *   8. otro texto → texto
 *   9. otro tipo (voz, sticker, ubicación…) → mensaje fijo
 */
import 'server-only';
import { llavePorChat } from '@/datos/llaves';
import { pareceCodigoQr } from '@/qr/brebe';
import { PREFIJOS_CALLBACK, type ContextoBot, type DepsBot, type ImagenEntrante } from './contexto';
import { conversaciones } from './conversacion';
import { manejarCallbackMenu } from './manejadores/callback-menu';
import { manejarCallbackPago } from './manejadores/callback-pago';
import { manejarCallbackPermiso } from './manejadores/callback-permiso';
import { manejarCodigo, manejarImagen } from './manejadores/foto';
import { manejarMonto } from './manejadores/monto';
import { manejarMotivo } from './manejadores/motivo';
import { manejarStart } from './manejadores/start';
import { manejarTexto } from './manejadores/texto';
import { intencionBasica } from './intencion-basica';
import { enviarMenu, responderAyuda, responderCupo, responderPagos } from './menu';
import type { Mensaje, Update } from './tipos';

export const MENSAJE_SIN_LLAVE = 'Este chat no tiene una llave. Pídele a quien te la dio un enlace de invitación.';
export const MENSAJE_TIPO_NO_SOPORTADO = 'Por ahora solo entiendo texto, botones y fotos de QR.';

const COMANDO_START = /^\/start(?:@[A-Za-z0-9_]+)?(?:\s|$)/;
/** `/comando` o `/comando@NombreDelBot`, con o sin argumentos. */
const COMANDO = /^\/([A-Za-z0-9_]+)(?:@[A-Za-z0-9_]+)?(?:\s|$)/;
/** Un texto de ayuda de hasta 30 caracteres se atiende antes de la conversación en curso. */
const MAX_AYUDA_CORTA = 30;
export const TEXTO_COMANDO_DESCONOCIDO = 'No te entendí bien.';

export type TipoUpdate = 'mensaje' | 'callback';

/** Tipo de update que el bot atiende; `null` para cualquier otro (se ignora). */
export function tipoDeUpdate(update: Update): TipoUpdate | null {
  if (update.message) return 'mensaje';
  if (update.callback_query) return 'callback';
  return null;
}

/** Chat al que se responde, o `null` si el update no trae ninguno. */
export function chatDeUpdate(update: Update): number | null {
  if (update.message) return update.message.chat.id;
  if (update.callback_query) return update.callback_query.message?.chat.id ?? update.callback_query.from.id;
  return null;
}

function imagenDe(m: Mensaje | undefined): ImagenEntrante | null {
  if (!m) return null;
  if (m.photo && m.photo.length > 0) {
    const mayor = m.photo.reduce((a, b) => (b.width * b.height >= a.width * a.height ? b : a));
    return { fileId: mayor.file_id, origen: 'foto', ...(mayor.file_size !== undefined ? { bytes: mayor.file_size } : {}) };
  }
  const d = m.document;
  if (d && d.mime_type?.toLowerCase().startsWith('image/')) {
    return { fileId: d.file_id, origen: 'documento', ...(d.file_size !== undefined ? { bytes: d.file_size } : {}) };
  }
  return null;
}

function sinPrefijo(datos: string, prefijo: string): string | null {
  return datos.startsWith(prefijo) ? datos.slice(prefijo.length) : null;
}

export async function enrutar(update: Update, deps: DepsBot): Promise<void> {
  const chatId = chatDeUpdate(update);
  if (tipoDeUpdate(update) === null || chatId === null) return;

  const mensaje = update.message ?? update.callback_query?.message ?? null;
  const textoCrudo = update.message?.text?.trim();
  const texto = textoCrudo ? textoCrudo : null;
  const callback = update.callback_query ?? null;

  const llave = await llavePorChat(chatId, { cliente: () => deps.db, log: (m) => console.error(m) });

  const ctx: ContextoBot = {
    update,
    updateId: update.update_id,
    chatId,
    llave,
    mensaje,
    texto,
    callback,
    datosCallback: null,
    imagen: null,
    conversacion: null,
  };

  // 1. /start
  if (texto !== null && COMANDO_START.test(texto)) return manejarStart(ctx, deps);

  // 2. Chat sin llave: respuesta fija y nada más.
  if (!llave) {
    if (callback) await deps.telegram.responderCallback(callback.id);
    await deps.telegram.enviar(chatId, MENSAJE_SIN_LLAVE);
    return;
  }

  // 3. Botones.
  if (callback) {
    const datos = callback.data ?? '';
    for (const [prefijo, manejador] of [
      [PREFIJOS_CALLBACK.pagar, manejarCallbackPago],
      [PREFIJOS_CALLBACK.cancelar, manejarCallbackPago],
      [PREFIJOS_CALLBACK.permiso, manejarCallbackPermiso],
      [PREFIJOS_CALLBACK.menu, manejarCallbackMenu],
    ] as const) {
      const resto = sinPrefijo(datos, prefijo);
      if (resto !== null) return manejador({ ...ctx, datosCallback: resto }, deps);
    }
    await deps.telegram.responderCallback(callback.id);
    return;
  }

  // 4. Imagen.
  const imagen = imagenDe(update.message);
  if (imagen) return manejarImagen({ ...ctx, imagen }, deps);

  if (texto !== null) {
    // 5. Comandos y ayuda corta, antes de la conversación en curso.
    const comando = COMANDO.exec(texto);
    if (comando) {
      switch ((comando[1] ?? '').toLowerCase()) {
        case 'ayuda':
          return responderAyuda(ctx, deps);
        case 'cupo':
          return responderCupo(ctx, deps);
        case 'pagos':
          return responderPagos(ctx, deps);
        case 'menu':
          return enviarMenu(ctx, deps);
        default:
          return enviarMenu(ctx, deps, TEXTO_COMANDO_DESCONOCIDO);
      }
    }
    if (texto.length <= MAX_AYUDA_CORTA && intencionBasica(texto) === 'ayuda') return responderAyuda(ctx, deps);

    // 6. Cadena de QR pegada.
    if (pareceCodigoQr(texto)) return manejarCodigo(ctx, deps);

    // 7. Conversación en curso.
    const conversacion = await conversaciones(deps).leer(chatId);
    if (conversacion?.estado === 'esperando_monto') return manejarMonto({ ...ctx, conversacion }, deps);
    if (conversacion?.estado === 'esperando_motivo') return manejarMotivo({ ...ctx, conversacion }, deps);

    // 8. Texto libre.
    return manejarTexto(ctx, deps);
  }

  // 9. Otro tipo de mensaje.
  await deps.telegram.enviar(chatId, MENSAJE_TIPO_NO_SOPORTADO);
}
