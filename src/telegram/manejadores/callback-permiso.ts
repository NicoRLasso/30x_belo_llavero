/**
 * Botón `permiso:<id>`: pedir una excepción (S-117). Debe llamar a
 * `responderCallback`. Stub de S-112. Firma fija: `(ctx, deps) => Promise<void>`.
 */
import type { ContextoBot, DepsBot } from '../contexto';

export async function manejarCallbackPermiso(ctx: ContextoBot, deps: DepsBot): Promise<void> {
  if (ctx.callback) await deps.telegram.responderCallback(ctx.callback.id);
  await deps.telegram.enviar(ctx.chatId, 'En construcción.');
}
