/**
 * Texto libre de un chat con llave, sin IA (S-116): palabras clave simples o
 * el menú. S-124 pondrá la IA encima y dejará esta ruta como respaldo.
 */
import type { ContextoBot, DepsBot } from "../contexto";
import { intencionBasica } from "../intencion-basica";
import { enviarMenu, responderCupo, responderPagos } from "../menu";
import { TEXTO_NO_ENTENDI } from "../plantillas/menu";

export async function manejarTexto(ctx: ContextoBot, deps: DepsBot): Promise<void> {
  const intencion = intencionBasica(ctx.texto ?? "");
  if (intencion === "cupo") return responderCupo(ctx, deps);
  if (intencion === "pagos") return responderPagos(ctx, deps);
  if (intencion === "menu") return enviarMenu(ctx, deps);
  await enviarMenu(ctx, deps, TEXTO_NO_ENTENDI);
}
