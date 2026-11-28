/**
 * POST /api/panel/llaves/[id]/estado (S-120): congela o descongela una llave del
 * espacio de la sesión. Cuerpo: { estado: "congelada" | "activa" }.
 * Idempotente. Descongelar una llave sin chat de Telegram la deja `invitada`.
 * 200 { ok, estado, cambio } · 400 · 401 · 403 · 404 · 500.
 */
import { z } from "zod";
import { exigirDueno } from "@/auth/servidor";
import { guardiaLlave, respuestaSesion, leerJson, respuesta } from "@/panel/guardia";
import { cambiarEstado } from "@/panel/reglas";

export const dynamic = "force-dynamic";

const Cuerpo = z.object({ estado: z.enum(["congelada", "activa"]) });

export async function POST(request: Request, contexto: { params: Promise<{ id: string }> }): Promise<Response> {
  let duenoId: string;
  try {
    ({ duenoId } = await exigirDueno());
  } catch (e) {
    return respuestaSesion(e);
  }
  const g = await guardiaLlave(request, contexto.params, duenoId);
  if (!g.ok) return g.respuesta;

  const crudo = await leerJson(request);
  const cuerpo = crudo.ok ? Cuerpo.safeParse(crudo.valor) : null;
  if (!cuerpo?.success) return respuesta({ ok: false, motivo: "CUERPO_INVALIDO" }, 400);

  try {
    const r = await cambiarEstado({ duenoId: g.duenoId, llaveId: g.llaveId, estado: cuerpo.data.estado });
    if (!r.ok) return respuesta({ ok: false, motivo: "LLAVE_NO_ENCONTRADA" }, 404);
    return respuesta({ ok: true, estado: r.estado, cambio: r.cambio }, 200);
  } catch (e) {
    console.error(`[panel] ${e instanceof Error ? e.message : "No se pudo cambiar el estado."}`);
    return respuesta({ ok: false, motivo: "ERROR_BASE" }, 500);
  }
}
