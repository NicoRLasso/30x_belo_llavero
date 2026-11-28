/**
 * Texto mientras la conversación está en `esperando_motivo` (S-117).
 * Stub de S-112. Firma fija: `(ctx, deps) => Promise<void>`.
 */
import type { ContextoBot, DepsBot } from '../contexto';

export async function manejarMotivo(ctx: ContextoBot, deps: DepsBot): Promise<void> {
  await deps.telegram.enviar(ctx.chatId, 'En construcción.');
}
