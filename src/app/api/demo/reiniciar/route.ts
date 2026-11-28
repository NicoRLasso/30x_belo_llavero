/**
 * POST /api/demo/reiniciar (S-107): devuelve el espacio de la sesión al estado
 * inicial. El espacio sale SOLO de `exigirDueno()`; el cuerpo solo admite
 * `{ mantenerVinculo?: boolean }` y cualquier otro campo se ignora.
 */
import { z } from "zod";
import { exigirDueno, NoAutorizado } from "@/auth/servidor";
import { crearClienteAdmin } from "@/datos/admin";
import { reiniciarEspacio } from "@/demo/espacio";
import { origenPermitido } from "@/espacios/crear";

export const dynamic = "force-dynamic";

const SIN_CACHE = { "Cache-Control": "private, no-store" } as const;

/** Pausa mínima entre dos reinicios del mismo espacio (S-137). */
export const PAUSA_REINICIO_SEGUNDOS = 60;

const Cuerpo = z.object({ mantenerVinculo: z.boolean().optional() });

export async function POST(request: Request): Promise<Response> {
  let duenoId: string;
  try {
    ({ duenoId } = await exigirDueno());
  } catch (e) {
    if (e instanceof NoAutorizado) {
      return Response.json({ ok: false, motivo: "NO_AUTORIZADO" }, { status: 401, headers: SIN_CACHE });
    }
    console.error("[demo] No se pudo validar la sesión.");
    return Response.json({ ok: false, motivo: "ERROR_SESION" }, { status: 500, headers: SIN_CACHE });
  }

  // Defensa contra peticiones de otro sitio con la cookie del visitante.
  const appUrl = z.url({ protocol: /^https?$/ }).safeParse(process.env.APP_URL);
  if (!appUrl.success) {
    console.error("[demo] Falta o es inválida APP_URL (ver .env.example).");
    return Response.json({ ok: false, motivo: "ERROR_CONFIGURACION" }, { status: 500, headers: SIN_CACHE });
  }
  if (!origenPermitido(request.headers.get("origin"), appUrl.data)) {
    return Response.json({ ok: false, motivo: "ORIGEN_NO_PERMITIDO" }, { status: 403, headers: SIN_CACHE });
  }

  const texto = await request.text();
  let crudo: unknown = {};
  if (texto.trim() !== "") {
    try {
      crudo = JSON.parse(texto);
    } catch {
      return Response.json({ ok: false, motivo: "CUERPO_INVALIDO" }, { status: 400, headers: SIN_CACHE });
    }
  }
  const cuerpo = Cuerpo.safeParse(crudo);
  if (!cuerpo.success) {
    return Response.json({ ok: false, motivo: "CUERPO_INVALIDO" }, { status: 400, headers: SIN_CACHE });
  }

  // Pausa mínima entre reinicios: la marca es atómica en la base. Si no se puede
  // comprobar, no se reinicia (falla cerrado).
  try {
    const { data, error } = await crearClienteAdmin().rpc("espacios_marcar_reinicio", {
      p_dueno_id: duenoId,
      p_min_segundos: PAUSA_REINICIO_SEGUNDOS,
    });
    if (error || typeof data !== "boolean") {
      console.error(`[demo] No se pudo marcar el reinicio: ${error?.code ?? "respuesta inválida"}`);
      return Response.json({ ok: false, motivo: "ERROR_REINICIO" }, { status: 500, headers: SIN_CACHE });
    }
    if (!data) {
      return Response.json({ ok: false, motivo: "REINICIO_MUY_SEGUIDO" }, { status: 429, headers: SIN_CACHE });
    }
  } catch {
    console.error("[demo] No se pudo marcar el reinicio.");
    return Response.json({ ok: false, motivo: "ERROR_REINICIO" }, { status: 500, headers: SIN_CACHE });
  }

  const t0 = performance.now();
  try {
    await reiniciarEspacio(duenoId, { mantenerVinculo: cuerpo.data.mantenerVinculo ?? false });
  } catch (e) {
    console.error(`[demo] ${e instanceof Error ? e.message : "No se pudo reiniciar el espacio."}`);
    return Response.json({ ok: false, motivo: "ERROR_REINICIO" }, { status: 500, headers: SIN_CACHE });
  }
  return Response.json({ ok: true, ms: Math.round(performance.now() - t0) }, { status: 200, headers: SIN_CACHE });
}
