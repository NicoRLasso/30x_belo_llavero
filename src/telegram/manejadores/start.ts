/**
 * `/start …`: vinculación por invitación (S-113) o menú (S-116).
 * `ctx.llave` puede ser `null` (el chat aún no está vinculado).
 * Firma fija: `(ctx, deps) => Promise<void>`.
 *
 * `/start <token>` canjea la invitación. Token usado, vencido, inexistente o
 * mal formado: el mismo mensaje. Los textos van sin `parse_mode` y sin el token.
 */
import { aceptarInvitacion } from "@/vinculacion/invitaciones";
import type { ContextoBot, DepsBot } from "../contexto";
import { MENSAJE_SIN_LLAVE } from "../enrutador";
import { enviarMenu } from "../menu";
import {
  MENSAJE_INVITACION_INVALIDA,
  MENSAJE_LLAVE_NO_ACTIVA,
  MENSAJE_YA_TIENES_LLAVE,
  mensajeBienvenida,
  mensajeRechazo,
} from "../plantillas/vinculacion";

/** Palabras tras `/start`: ninguna, una (el token) o más de una (inválido). */
function argumentos(texto: string | null): string[] {
  return (texto ?? "").trim().split(/\s+/).slice(1).filter((p) => p !== "");
}

export async function manejarStart(ctx: ContextoBot, deps: DepsBot): Promise<void> {
  const args = argumentos(ctx.texto);

  if (args.length === 0) {
    if (!ctx.llave) await deps.telegram.enviar(ctx.chatId, MENSAJE_SIN_LLAVE);
    else if (ctx.llave.estado === "activa") await enviarMenu(ctx, deps, MENSAJE_YA_TIENES_LLAVE);
    else await deps.telegram.enviar(ctx.chatId, MENSAJE_LLAVE_NO_ACTIVA);
    return;
  }

  const token = args.length === 1 ? args[0] : undefined;
  if (token === undefined) {
    await deps.telegram.enviar(ctx.chatId, MENSAJE_INVITACION_INVALIDA);
    return;
  }

  const r = await aceptarInvitacion({ token, chatId: ctx.chatId });
  if (!r.ok) {
    await deps.telegram.enviar(ctx.chatId, mensajeRechazo(r.motivo));
    return;
  }
  await enviarMenu(
    ctx,
    deps,
    mensajeBienvenida({
      nombreLlave: r.llave.nombre,
      nombreDueno: r.nombreDueno,
      disponibleCop: r.disponibleCop,
      movidoDesdeOtroEspacio: r.movidoDesdeOtroEspacio,
    }),
  );
}
