/**
 * Texto mientras la conversación está en `esperando_monto` (S-114): el QR no
 * traía monto y la persona lo escribe ("35000", "35.000", "35 mil"...: S-133,
 * `leerMontoEscrito`). Se permiten dos respuestas inválidas; la tercera borra
 * la conversación. Firma fija: `(ctx, deps) => Promise<void>`.
 */
import 'server-only';
import { leerMontoEscrito } from '@/dominio/monto-escrito';
import { ContextoMonto, proponerDesdeCadena } from '@/pagos/proponer';
import type { ContextoBot, DepsBot } from '../contexto';
import { conversaciones } from '../conversacion';
import { MENSAJE_MONTO_ABANDONADO, mensajeMontoNoEntendido } from '../plantillas/monto';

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

  const lectura = leerMontoEscrito(texto ?? '');
  if (lectura.tipo === 'pedir_de_nuevo') {
    if (datos.data.fallos >= 2) {
      await conv.borrar(ctx.chatId);
      await deps.telegram.enviar(ctx.chatId, MENSAJE_MONTO_ABANDONADO);
      return;
    }
    await conv.fijar(ctx.chatId, 'esperando_monto', { ...datos.data, fallos: datos.data.fallos + 1 });
    await deps.telegram.enviar(ctx.chatId, mensajeMontoNoEntendido(lectura.motivo));
    return;
  }

  await conv.borrar(ctx.chatId);
  await proponerDesdeCadena(
    { chatId: ctx.chatId, llave, cadena: datos.data.cadena, textoPersona: datos.data.textoPersona, montoCop: lectura.cop },
    deps,
  );
}
