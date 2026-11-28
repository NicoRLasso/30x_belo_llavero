/**
 * Menú con botones, sin IA (S-116). Solo consulta: no paga, no cambia reglas
 * ni crea solicitudes. Todo dato sale de la llave del chat (`ctx.llave`), nunca
 * de un identificador que venga en el mensaje o en el botón.
 */
import "server-only";
import { registrar } from "@/datos/auditoria";
import { estadoDeLlave, ultimosMovimientos, type DepsLlaves } from "@/datos/llaves";
import type { Boton } from "./cliente";
import { datosBoton, PREFIJOS_CALLBACK, type ContextoBot, type DepsBot } from "./contexto";
import * as plantilla from "./plantillas/menu";
import type { OpcionMenu } from "./plantillas/menu";

const log = (m: string) => console.error(m);

export const BOTONES_MENU: Boton[][] = [
  [{ texto: "¿Cuánto me queda?", datos: datosBoton(PREFIJOS_CALLBACK.menu, "cupo") }],
  [{ texto: "Mis pagos", datos: datosBoton(PREFIJOS_CALLBACK.menu, "pagos") }],
  [{ texto: "Ayuda", datos: datosBoton(PREFIJOS_CALLBACK.menu, "ayuda") }],
];

/**
 * Envía el menú. `textoPrevio` va arriba, en el mismo mensaje; si ya termina en
 * "Elige una opción:" no se repite.
 */
export async function enviarMenu(ctx: ContextoBot, deps: DepsBot, textoPrevio?: string): Promise<void> {
  const texto = !textoPrevio
    ? plantilla.TEXTO_MENU
    : textoPrevio.endsWith(plantilla.TEXTO_MENU)
      ? textoPrevio
      : `${textoPrevio}\n\n${plantilla.TEXTO_MENU}`;
  await deps.telegram.enviar(ctx.chatId, texto, BOTONES_MENU);
}

function depsLlaves(deps: DepsBot): DepsLlaves {
  return { cliente: () => deps.db, log };
}

async function auditar(ctx: ContextoBot, deps: DepsBot, opcion: OpcionMenu): Promise<void> {
  if (!ctx.llave) return;
  await registrar(
    {
      duenoId: ctx.llave.dueno_id,
      llaveId: ctx.llave.id,
      actor: "sistema",
      evento: `menu_${opcion}`,
      datos: { origen: ctx.callback ? "boton" : "texto" },
    },
    { cliente: () => deps.db, log },
  );
}

async function nombreDueno(duenoId: string, deps: DepsBot): Promise<string | null> {
  const { data, error } = await deps.db.from("duenos").select("nombre").eq("id", duenoId).maybeSingle();
  if (error || !data) return null;
  return data.nombre;
}

async function fallo(ctx: ContextoBot, deps: DepsBot, e: unknown): Promise<void> {
  // Solo la clase del error: nunca datos ni mensajes internos.
  log(`[menu] fallo de lectura: ${e instanceof Error ? e.name : typeof e}`);
  await deps.telegram.enviar(ctx.chatId, plantilla.MENSAJE_FALLO_CONSULTA);
}

/** "¿Cuánto me queda?": cupo, gastado y reglas de la llave del chat. */
export async function responderCupo(ctx: ContextoBot, deps: DepsBot): Promise<void> {
  const llave = ctx.llave;
  if (!llave) return;
  try {
    const estado = await estadoDeLlave(llave.id, deps.ahora(), depsLlaves(deps));
    const dueno = llave.estado === "activa" ? null : await nombreDueno(llave.dueno_id, deps);
    const texto = plantilla.cupo({
      estado: llave.estado,
      periodo: llave.periodo,
      cupoCop: llave.cupo_cop,
      gastadoCop: estado.gastadoPeriodoCop,
      topePagoCop: llave.tope_pago_cop,
      categorias: llave.categorias,
      nombreDueno: dueno,
    });
    await deps.telegram.enviar(ctx.chatId, texto, BOTONES_MENU);
    await auditar(ctx, deps, "cupo");
  } catch (e) {
    await fallo(ctx, deps, e);
  }
}

/** "Mis pagos": últimos 5 movimientos de la llave del chat. */
export async function responderPagos(ctx: ContextoBot, deps: DepsBot): Promise<void> {
  const llave = ctx.llave;
  if (!llave) return;
  try {
    const movs = await ultimosMovimientos(llave.id, 5, depsLlaves(deps));
    await deps.telegram.enviar(ctx.chatId, plantilla.pagos(movs), BOTONES_MENU);
    await auditar(ctx, deps, "pagos");
  } catch (e) {
    await fallo(ctx, deps, e);
  }
}

/** "Ayuda": texto fijo con el primer nombre del dueño; si no se puede leer, "quien te dio la llave". */
export async function responderAyuda(ctx: ContextoBot, deps: DepsBot): Promise<void> {
  let dueno: string | null = null;
  try {
    dueno = ctx.llave ? await nombreDueno(ctx.llave.dueno_id, deps) : null;
  } catch {
    dueno = null;
  }
  await deps.telegram.enviar(ctx.chatId, plantilla.ayuda(dueno), BOTONES_MENU);
  await auditar(ctx, deps, "ayuda");
}
