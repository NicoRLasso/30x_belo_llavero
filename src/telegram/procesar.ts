/**
 * Procesamiento de un update ya aceptado por el webhook (S-112). Corre dentro
 * de `after()`: nunca lanza. Ante un error registra solo el tipo de update, el
 * `update_id` y la clase del error (nunca texto, fotos ni datos personales) y
 * avisa al chat con un mensaje genérico. El camino de error no paga nada.
 *
 * `depsReales()` es archivo compartido (plan §2.4): después de S-112 solo
 * S-124 lo toca, para conectar `ia`.
 */
import 'server-only';
import { crearClienteAdmin, type ClienteAdmin } from '@/datos/admin';
import { compararConQr, interpretar } from '@/ia';
import { editarMensaje, editarTeclado, enviarMensaje, ErrorTelegram, responderCallback } from './cliente';
import type { DepsBot, TelegramTolerante } from './contexto';
import { chatDeUpdate, enrutar, tipoDeUpdate } from './enrutador';
import type { Update } from './tipos';

export const MENSAJE_ERROR_GENERICO = 'Algo falló de nuestro lado. Intenta de nuevo en un momento.';

export class ErrorIdempotencia extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'ErrorIdempotencia';
  }
}

function registrarFallo(metodo: string, e: unknown): void {
  // Solo método y código: la descripción de Telegram no se registra.
  const codigo = e instanceof ErrorTelegram ? e.codigo : 0;
  console.warn(`[telegram] ${metodo} falló (código ${codigo}); el flujo sigue`);
}

/** Envuelve el cliente de S-111 para que ningún envío corte el flujo. */
export function telegramTolerante(
  cliente: {
    enviarMensaje: typeof enviarMensaje;
    editarMensaje: typeof editarMensaje;
    responderCallback: typeof responderCallback;
    /** S-166: opcional para que los dobles de siempre sigan sirviendo. */
    editarTeclado?: typeof editarTeclado;
  } = { enviarMensaje, editarMensaje, responderCallback, editarTeclado },
): TelegramTolerante {
  return {
    async enviar(chatId, texto, botones) {
      try {
        return await cliente.enviarMensaje(chatId, texto, botones);
      } catch (e) {
        registrarFallo('sendMessage', e);
        return null;
      }
    },
    async editar(chatId, messageId, texto, botones) {
      try {
        await cliente.editarMensaje(chatId, messageId, texto, botones);
        return true;
      } catch (e) {
        registrarFallo('editMessageText', e);
        return false;
      }
    },
    async responderCallback(callbackId, texto) {
      try {
        await cliente.responderCallback(callbackId, texto);
        return true;
      } catch (e) {
        registrarFallo('answerCallbackQuery', e);
        return false;
      }
    },
    async quitarTeclado(chatId, messageId) {
      if (!cliente.editarTeclado) return false;
      try {
        await cliente.editarTeclado(chatId, messageId);
        return true;
      } catch (e) {
        registrarFallo('editMessageReplyMarkup', e);
        return false;
      }
    },
  };
}

/** Dependencias reales del bot. Lanza si falta la configuración de Supabase. */
export function depsReales(): DepsBot {
  return {
    telegram: telegramTolerante(),
    ahora: () => new Date(),
    db: crearClienteAdmin(),
    ia: { interpretar, compararConQr },
  };
}

/**
 * Marca el `update_id` como recibido (`insert … on conflict do nothing
 * returning update_id`). `true` si es nuevo; `false` si ya estaba (repetido,
 * también si llegan dos copias a la vez: la clave primaria decide). Lanza
 * `ErrorIdempotencia` si la base falla.
 */
export async function marcarUpdateNuevo(db: Pick<ClienteAdmin, 'from'>, updateId: number): Promise<boolean> {
  const { data, error } = await db
    .from('telegram_updates')
    .upsert({ update_id: updateId }, { onConflict: 'update_id', ignoreDuplicates: true })
    .select('update_id');
  if (error) {
    console.error(`[telegram] no se pudo registrar el update ${updateId}: ${error.code ?? 'sin código'}`);
    throw new ErrorIdempotencia('No se pudo registrar el update.');
  }
  return Array.isArray(data) && data.length > 0;
}

/**
 * S-136: el bot solo atiende chats privados. Un mensaje vale si `chat.type` es
 * `private`; un botón vale si además lo toca la misma persona del chat
 * (`from.id === chat.id`). Falta de `type` o cualquier otro valor: no vale.
 */
function esUpdateAtendible(update: Update): boolean {
  if (update.message) return update.message.chat.type === 'private';
  const cb = update.callback_query;
  if (cb) {
    const m = cb.message;
    return m !== undefined && m.chat.type === 'private' && cb.from.id === m.chat.id;
  }
  return true;
}

/** Procesa un update. Nunca lanza. */
export async function procesarUpdate(update: Update, deps: DepsBot): Promise<void> {
  if (!esUpdateAtendible(update)) {
    console.warn('[telegram] update de chat no privado ignorado');
    try {
      // Solo quita el "cargando" del botón; no se envía nada ni se lee la llave.
      if (update.callback_query) await deps.telegram.responderCallback(update.callback_query.id);
    } catch {
      // `deps.telegram` es tolerante; esto solo cubre una implementación que lance.
    }
    return;
  }
  try {
    await enrutar(update, deps);
  } catch (e) {
    const tipo = tipoDeUpdate(update) ?? 'otro';
    const clase = e instanceof Error ? e.name : typeof e;
    console.error(`[telegram] error procesando update ${update.update_id} (${tipo}): ${clase}`);
    try {
      if (update.callback_query) await deps.telegram.responderCallback(update.callback_query.id);
      const chatId = chatDeUpdate(update);
      if (chatId !== null) await deps.telegram.enviar(chatId, MENSAJE_ERROR_GENERICO);
    } catch {
      // `deps.telegram` es tolerante; esto solo cubre una implementación que lance.
    }
  }
}
