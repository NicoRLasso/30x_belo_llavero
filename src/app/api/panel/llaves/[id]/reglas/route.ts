/**
 * POST /api/panel/llaves/[id]/reglas (S-120): cambia las reglas de una llave del
 * espacio de la sesión. Es el único camino para cambiar reglas.
 * Cuerpo: { periodo, cupoCop, topePagoCop, categorias, maxPagosDia }.
 * 200 { ok, reglas } · 400 { motivo, errores } · 401 · 403 · 404 · 500.
 */
import { exigirDueno } from "@/auth/servidor";
import { guardiaLlave, respuestaSesion, leerJson, respuesta } from "@/panel/guardia";
import { validarReglas } from "@/panel/esquema-reglas";
import { guardarReglas } from "@/panel/reglas";

export const dynamic = "force-dynamic";

export async function POST(request: Request, contexto: { params: Promise<{ id: string }> }): Promise<Response> {
  let duenoId: string;
  try {
    ({ duenoId } = await exigirDueno());
  } catch (e) {
    return respuestaSesion(e);
  }
  const g = await guardiaLlave(request, contexto.params, duenoId);
  if (!g.ok) return g.respuesta;

  const cuerpo = await leerJson(request);
  if (!cuerpo.ok) return respuesta({ ok: false, motivo: "CUERPO_INVALIDO" }, 400);
  const v = validarReglas(cuerpo.valor);
  if (!v.ok) return respuesta({ ok: false, motivo: "REGLAS_INVALIDAS", errores: v.errores }, 400);

  try {
    const r = await guardarReglas({ duenoId: g.duenoId, llaveId: g.llaveId, reglas: v.reglas });
    if (!r.ok) return respuesta({ ok: false, motivo: "LLAVE_NO_ENCONTRADA" }, 404);
    return respuesta({ ok: true, reglas: r.reglas }, 200);
  } catch (e) {
    console.error(`[panel] ${e instanceof Error ? e.message : "No se pudieron guardar las reglas."}`);
    return respuesta({ ok: false, motivo: "ERROR_BASE" }, 500);
  }
}
