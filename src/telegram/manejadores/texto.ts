/**
 * Texto libre de un chat con llave: menú (S-116) o IA (S-124).
 * Stub de S-112. Firma fija: `(ctx, deps) => Promise<void>`.
 */
import type { ContextoBot, DepsBot } from '../contexto';

export async function manejarTexto(ctx: ContextoBot, deps: DepsBot): Promise<void> {
  await deps.telegram.enviar(ctx.chatId, 'En construcción.');
}
