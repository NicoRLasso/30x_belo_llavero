/**
 * Botones `pagar:<id>` y `cancelar:<id>` (S-115). `ctx.callback.data` trae el
 * prefijo; `ctx.datosCallback`, solo el id. Debe llamar a `responderCallback`.
 * Stub de S-112. Firma fija: `(ctx, deps) => Promise<void>`.
 */
import type { ContextoBot, DepsBot } from '../contexto';

export async function manejarCallbackPago(ctx: ContextoBot, deps: DepsBot): Promise<void> {
  if (ctx.callback) await deps.telegram.responderCallback(ctx.callback.id);
  await deps.telegram.enviar(ctx.chatId, 'En construcción.');
}
