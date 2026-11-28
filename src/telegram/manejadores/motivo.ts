/**
 * Texto mientras la conversación está en `esperando_motivo` (S-117), y el envío
 * de la solicitud que comparte con el botón "Enviar sin motivo". El texto de la
 * persona es dato no confiable: `crearSolicitud` lo sanea y lo guarda; aquí no
 * se interpreta ni cambia nada más. Firma fija: `(ctx, deps) => Promise<void>`.
 */
import 'server-only';
import { z } from 'zod';
import { crearSolicitud, limpiarMotivoPersona, type ResultadoCrearSolicitud } from '@/excepciones/crear';
import type { ContextoBot, DepsBot } from '../contexto';
import { conversaciones } from '../conversacion';
import {
  MENSAJE_MOTIVO_NO_LEGIBLE,
  MENSAJE_MOTIVO_VENCIDO,
  MENSAJE_NO_SE_PUDO_ENVIAR,
  MENSAJE_NO_SE_PUEDE_PEDIR,
  MENSAJE_YA_CABE_EN_REGLAS,
  mensajeSolicitudEnviada,
  mensajeYaPediste,
} from '../plantillas/excepcion';
import { MENSAJE_BOTON_INVALIDO } from '../plantillas/pago';

/** Contexto de la conversación `esperando_motivo`. */
export const ContextoMotivo = z.object({ intentoId: z.uuid() });

function textoDeResultado(r: ResultadoCrearSolicitud): string {
  switch (r.tipo) {
    case 'creada':
      return mensajeSolicitudEnviada(r.dueno);
    case 'ya_existe':
      return mensajeYaPediste(r.dueno);
    case 'no_se_puede':
      return MENSAJE_NO_SE_PUEDE_PEDIR;
    case 'ya_cabe':
      return MENSAJE_YA_CABE_EN_REGLAS;
    case 'boton_invalido':
      return MENSAJE_BOTON_INVALIDO;
  }
}

/**
 * Crea la solicitud y responde. Nunca lanza: un fallo inesperado deja la
 * conversación (la persona puede reintentar) y responde un mensaje genérico.
 */
export async function enviarSolicitud(
  ctx: ContextoBot,
  deps: DepsBot,
  intentoId: string,
  motivoPersona: string | null,
): Promise<void> {
  const llave = ctx.llave;
  if (!llave) return;
  try {
    const r = await crearSolicitud({ intento: { id: intentoId }, llave, motivoPersona }, deps);
    await conversaciones(deps).borrar(ctx.chatId);
    await deps.telegram.enviar(ctx.chatId, textoDeResultado(r));
  } catch (e) {
    console.error(`[motivo] fallo inesperado: ${e instanceof Error ? e.name : 'error'}`);
    await deps.telegram.enviar(ctx.chatId, MENSAJE_NO_SE_PUDO_ENVIAR);
  }
}

export async function manejarMotivo(ctx: ContextoBot, deps: DepsBot): Promise<void> {
  const { llave, conversacion } = ctx;
  if (!llave || conversacion?.estado !== 'esperando_motivo') return;

  const datos = ContextoMotivo.safeParse(conversacion.contexto);
  if (!datos.success) {
    await conversaciones(deps).borrar(ctx.chatId);
    await deps.telegram.enviar(ctx.chatId, MENSAJE_MOTIVO_VENCIDO);
    return;
  }

  const motivo = limpiarMotivoPersona(ctx.texto);
  if (motivo === null) {
    await deps.telegram.enviar(ctx.chatId, MENSAJE_MOTIVO_NO_LEGIBLE);
    return;
  }
  await enviarSolicitud(ctx, deps, datos.data.intentoId, motivo);
}
