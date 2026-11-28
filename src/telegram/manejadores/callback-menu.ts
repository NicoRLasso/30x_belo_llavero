/**
 * Botón `menu:<opción>` (S-116). Las opciones son una lista cerrada; una
 * desconocida o vacía solo se responde (para quitar el "cargando" del botón).
 * Solo consulta: no paga ni cambia nada.
 */
import type { ContextoBot, DepsBot } from "../contexto";
import { responderAyuda, responderCupo, responderPagos } from "../menu";
import { OPCIONES_MENU, type OpcionMenu } from "../plantillas/menu";

function opcionDe(datos: string | null): OpcionMenu | null {
  return OPCIONES_MENU.find((o) => o === datos) ?? null;
}

export async function manejarCallbackMenu(ctx: ContextoBot, deps: DepsBot): Promise<void> {
  if (ctx.callback) await deps.telegram.responderCallback(ctx.callback.id);
  const opcion = opcionDe(ctx.datosCallback);
  if (opcion === null || !ctx.llave) return;
  if (opcion === "cupo") return responderCupo(ctx, deps);
  if (opcion === "pagos") return responderPagos(ctx, deps);
  return responderAyuda(ctx, deps);
}
