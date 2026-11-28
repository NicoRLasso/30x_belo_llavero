/**
 * `/start …`: vinculación por invitación (S-113) o menú (S-116).
 * `ctx.llave` puede ser `null` (el chat aún no está vinculado).
 * Stub de S-112. Firma fija: `(ctx, deps) => Promise<void>`.
 */
import type { ContextoBot, DepsBot } from '../contexto';

export async function manejarStart(ctx: ContextoBot, deps: DepsBot): Promise<void> {
  await deps.telegram.enviar(ctx.chatId, 'En construcción.');
}
