/**
 * POST /api/panel/llaves/[id]/invitacion (S-120): crea la invitación de una llave
 * del espacio de la sesión. Sin cuerpo. 200 { ok, enlace, expiraEn }.
 * El token en claro viaja SOLO en esta respuesta (`no-store`): no se guarda, no
 * se registra y no se audita. Crear otra deja sin efecto la anterior (S-113).
 */
import { registrar } from "@/datos/auditoria";
import { exigirDueno } from "@/auth/servidor";
import { guardiaLlave, respuestaSesion, respuesta } from "@/panel/guardia";
import { crearInvitacionDeSesion, depsInvitacionesReales, ErrorInvitacion } from "@/vinculacion/invitaciones";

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

  try {
    // La sesión ya se validó arriba: se le pasa el mismo espacio para no repetir la consulta.
    const { enlace, expiraEn } = await crearInvitacionDeSesion(g.llaveId, depsInvitacionesReales, async () => ({
      duenoId: g.duenoId,
    }));
    await registrar({
      duenoId: g.duenoId,
      llaveId: g.llaveId,
      actor: "dueno",
      evento: "invitacion_creada",
      datos: { expiraEn },
    });
    return respuesta({ ok: true, enlace, expiraEn }, 200);
  } catch (e) {
    if (e instanceof ErrorInvitacion) {
      if (e.codigo === "LLAVE_AJENA") return respuesta({ ok: false, motivo: "LLAVE_NO_ENCONTRADA" }, 404);
      if (e.codigo === "CONFIGURACION") return respuesta({ ok: false, motivo: "ERROR_CONFIGURACION" }, 500);
    }
    console.error("[panel] No se pudo crear la invitación.");
    return respuesta({ ok: false, motivo: "ERROR_BASE" }, 500);
  }
}
