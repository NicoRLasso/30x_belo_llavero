/**
 * Botones `permiso:<intentoId>` y `permiso:<intentoId>:sin` (S-117). Responde el
 * callback de inmediato (un fallo no corta el flujo). `permiso:<id>` valida el
 * intento y pide el motivo; `:sin` envía la solicitud sin motivo. Pedir permiso
 * no paga ni cambia reglas: crear la solicitud está en `src/excepciones/crear.ts`.
 * Firma fija: `(ctx, deps) => Promise<void>`.
 */
import 'server-only';
import { z } from 'zod';
import { intentoPorId } from '@/datos/intentos';
import { solicitudPorIntento } from '@/datos/solicitudes';
import { nombreDuenoDe, reevaluar } from '@/excepciones/crear';
import { datosBoton, PREFIJOS_CALLBACK, type ContextoBot, type DepsBot } from '../contexto';
import { conversaciones } from '../conversacion';
import {
  MENSAJE_MOTIVO_VENCIDO,
  MENSAJE_NO_SE_PUDO_ENVIAR,
  MENSAJE_NO_SE_PUEDE_PEDIR,
  MENSAJE_YA_CABE_EN_REGLAS,
  mensajePideMotivo,
  mensajeYaPediste,
  TEXTO_BOTON_SIN_MOTIVO,
} from '../plantillas/excepcion';
import { MENSAJE_BOTON_INVALIDO } from '../plantillas/pago';
import { ContextoMotivo, enviarSolicitud } from './motivo';

const Datos = z.tuple([z.uuid()]).or(z.tuple([z.uuid(), z.literal('sin')]));

/**
 * Valida el intento y pide el motivo. Lo usan el botón `permiso:<id>` y S-124.
 * No responde callbacks: eso lo hace quien tiene el callback.
 */
export async function iniciarPermiso(ctx: ContextoBot, intentoId: string, deps: DepsBot): Promise<void> {
  const llave = ctx.llave;
  const decir = (texto: string) => deps.telegram.enviar(ctx.chatId, texto);
  if (!llave || llave.telegram_chat_id !== ctx.chatId) {
    await decir(MENSAJE_BOTON_INVALIDO);
    return;
  }
  try {
    const intento = await intentoPorId(deps.db, intentoId, llave.id);
    if (!intento) return void (await decir(MENSAJE_BOTON_INVALIDO));
    const dueno = await nombreDuenoDe(deps.db, llave);

    const previa = await solicitudPorIntento(deps.db, intento.id, llave.id);
    if (previa) return void (await decir(previa.estado === 'pendiente' ? mensajeYaPediste(dueno) : MENSAJE_BOTON_INVALIDO));
    if (intento.estado !== 'bloqueado') return void (await decir(MENSAJE_BOTON_INVALIDO));

    const evaluacion = await reevaluar(intento, llave, deps);
    if (evaluacion.tipo === 'bloqueado') return void (await decir(MENSAJE_NO_SE_PUEDE_PEDIR));
    if (evaluacion.tipo === 'permitido') return void (await decir(MENSAJE_YA_CABE_EN_REGLAS));

    await conversaciones(deps).fijar(ctx.chatId, 'esperando_motivo', { intentoId: intento.id });
    await deps.telegram.enviar(ctx.chatId, mensajePideMotivo(dueno), [
      [{ texto: TEXTO_BOTON_SIN_MOTIVO, datos: datosBoton(PREFIJOS_CALLBACK.permiso, `${intento.id}:sin`) }],
    ]);
  } catch (e) {
    console.error(`[callback-permiso] fallo inesperado: ${e instanceof Error ? e.name : 'error'}`);
    await decir(MENSAJE_NO_SE_PUDO_ENVIAR);
  }
}

export async function manejarCallbackPermiso(ctx: ContextoBot, deps: DepsBot): Promise<void> {
  if (ctx.callback) await deps.telegram.responderCallback(ctx.callback.id);
  const partes = Datos.safeParse((ctx.datosCallback ?? '').split(':'));
  if (!partes.success) {
    await deps.telegram.enviar(ctx.chatId, MENSAJE_BOTON_INVALIDO);
    return;
  }
  const intentoId = partes.data[0];
  if (partes.data.length === 1) return iniciarPermiso(ctx, intentoId, deps);

  // "Enviar sin motivo" solo vale mientras la conversación de ese intento siga vigente.
  let vigente = false;
  try {
    const conv = await conversaciones(deps).leer(ctx.chatId);
    const c = conv?.estado === 'esperando_motivo' ? ContextoMotivo.safeParse(conv.contexto) : null;
    vigente = c?.success === true && c.data.intentoId === intentoId;
  } catch {
    await deps.telegram.enviar(ctx.chatId, MENSAJE_NO_SE_PUDO_ENVIAR);
    return;
  }
  if (!vigente) {
    await deps.telegram.enviar(ctx.chatId, MENSAJE_MOTIVO_VENCIDO);
    return;
  }
  await enviarSolicitud(ctx, deps, intentoId, null);
}
