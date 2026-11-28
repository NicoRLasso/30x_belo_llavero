/**
 * Botones `pagar:<id>` y `cancelar:<id>` (S-115). `ctx.callback.data` trae el
 * prefijo; `ctx.datosCallback`, solo el id. Responde el callback de inmediato
 * (un fallo no corta el flujo) y delega en `src/pagos/confirmar.ts`.
 */
import { cancelarIntento, confirmarPago } from '@/pagos/confirmar';
import { PREFIJOS_CALLBACK, type ContextoBot, type DepsBot } from '../contexto';
import { MENSAJE_BOTON_INVALIDO } from '../plantillas/pago';

export async function manejarCallbackPago(ctx: ContextoBot, deps: DepsBot): Promise<void> {
  if (ctx.callback) await deps.telegram.responderCallback(ctx.callback.id);
  const id = ctx.datosCallback;
  const datos = ctx.callback?.data ?? '';
  if (id === null) {
    await deps.telegram.enviar(ctx.chatId, MENSAJE_BOTON_INVALIDO);
    return;
  }
  if (datos.startsWith(PREFIJOS_CALLBACK.cancelar)) {
    await cancelarIntento(ctx, id, deps);
  } else if (datos.startsWith(PREFIJOS_CALLBACK.pagar)) {
    await confirmarPago(ctx, id, deps);
  } else {
    await deps.telegram.enviar(ctx.chatId, MENSAJE_BOTON_INVALIDO);
  }
}
