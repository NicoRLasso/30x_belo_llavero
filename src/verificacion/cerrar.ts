/**
 * Cancelación con enlace vigente (S-166). Con el interruptor encendido, después
 * de que `cancelarIntento` termina, el manejador del botón llama aquí: los
 * enlaces sin usar del intento quedan `cancelado` y sus mensajes pierden el
 * botón "Confirmar que soy yo" (se editan a "Pago cancelado…" sin teclado).
 *
 * No cancela nada por sí mismo: solo actúa si el intento YA está `cancelado`.
 * No paga ni importa el pago ni Belo. Nunca lanza ni registra token, hash ni URL.
 */
import 'server-only';
import { intentoPorId } from '@/datos/intentos';
import type { ContextoBot, DepsBot } from '@/telegram/contexto';
import { MENSAJE_PAGO_CANCELADO } from '@/telegram/plantillas/pago';
import { cerrarEnlacesPorCancelacion } from './tokens';

function log(mensaje: string): void {
  console.error(mensaje);
}

export async function cerrarEnlacesDeCancelado(ctx: ContextoBot, intentoId: string, deps: DepsBot): Promise<void> {
  try {
    const llave = ctx.llave;
    if (!llave || llave.telegram_chat_id !== ctx.chatId) return;
    const intento = await intentoPorId(deps.db, intentoId, llave.id);
    if (!intento || intento.llave_id !== llave.id || intento.dueno_id !== llave.dueno_id) return;
    if (intento.estado !== 'cancelado') return;

    const cerrados = await cerrarEnlacesPorCancelacion(deps.db, intento.id, deps.ahora());
    // El mensaje tocado ya lo editó `cancelarIntento`; los demás se editan aquí.
    const tocado = ctx.mensaje?.message_id;
    const editados = new Set<number>();
    for (const e of cerrados) {
      const m = e.telegram_message_id;
      if (m === null || m === tocado || e.chat_id !== ctx.chatId || editados.has(m)) continue;
      editados.add(m);
      let ok = false;
      try {
        ok = await deps.telegram.editar(ctx.chatId, m, MENSAJE_PAGO_CANCELADO);
      } catch (err) {
        log(`[verificacion] no se editó el mensaje del enlace cancelado (${err instanceof Error ? err.name : 'error'})`);
        continue;
      }
      if (!ok) log('[verificacion] Telegram no aceptó la edición del mensaje del enlace cancelado; el flujo sigue');
    }
  } catch (e) {
    log(`[verificacion] fallo al cerrar los enlaces del intento cancelado: ${e instanceof Error ? e.name : 'error'}`);
  }
}
