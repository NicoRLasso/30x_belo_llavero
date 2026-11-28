/**
 * Texto mientras la conversación está en `esperando_monto` (S-114): el QR no
 * traía monto y la persona lo escribe. Solo "35000" o "35.000" (`leerMontoCop`).
 * Un monto inválido repite la pregunta una vez; el segundo inválido borra la
 * conversación. Firma fija: `(ctx, deps) => Promise<void>`.
 */
import 'server-only';
import { leerMontoCop } from '@/dominio/dinero';
import { MAX_MONTO_TRANSACCION_COP } from '@/dominio/reglas';
import { ContextoMonto, proponerDesdeCadena } from '@/pagos/proponer';
import type { ContextoBot, DepsBot } from '../contexto';
import { conversaciones } from '../conversacion';
import { MENSAJE_MONTO_ABANDONADO, MENSAJE_MONTO_INVALIDO } from '../plantillas/pago';

export async function manejarMonto(ctx: ContextoBot, deps: DepsBot): Promise<void> {
  const { llave, conversacion, texto } = ctx;
  if (!llave || conversacion?.estado !== 'esperando_monto') return;
  const conv = conversaciones(deps);

  const datos = ContextoMonto.safeParse(conversacion.contexto);
  if (!datos.success) {
    await conv.borrar(ctx.chatId);
    await deps.telegram.enviar(ctx.chatId, MENSAJE_MONTO_ABANDONADO);
    return;
  }

  const monto = texto === null ? null : leerMontoCop(texto);
  if (monto === null || monto <= 0 || monto > MAX_MONTO_TRANSACCION_COP) {
    if (datos.data.fallos >= 1) {
      await conv.borrar(ctx.chatId);
      await deps.telegram.enviar(ctx.chatId, MENSAJE_MONTO_ABANDONADO);
      return;
    }
    await conv.fijar(ctx.chatId, 'esperando_monto', { ...datos.data, fallos: datos.data.fallos + 1 });
    await deps.telegram.enviar(ctx.chatId, MENSAJE_MONTO_INVALIDO);
    return;
  }

  await conv.borrar(ctx.chatId);
  await proponerDesdeCadena(
    { chatId: ctx.chatId, llave, cadena: datos.data.cadena, textoPersona: datos.data.textoPersona, montoCop: monto },
    deps,
  );
}
