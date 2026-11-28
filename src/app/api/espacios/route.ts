/**
 * POST /api/espacios (S-110a): crea un espacio de prueba y deja la sesión
 * anónima en las cookies de la respuesta. Misma función y mismos límites que
 * la Server Action `probar()`. El cuerpo no se lee: nada de lo que envíe el
 * cliente elige el espacio.
 */
import { z } from "zod";
import { crearEspacio, origenPermitido } from "@/espacios/crear";

export const dynamic = "force-dynamic";

const EntornoRuta = z.object({ APP_URL: z.url({ protocol: /^https?$/ }) });

const SIN_CACHE = { "Cache-Control": "private, no-store" } as const;

export async function POST(request: Request): Promise<Response> {
  const entorno = EntornoRuta.safeParse({ APP_URL: process.env.APP_URL });
  if (!entorno.success) {
    console.error("[espacios] Falta o es inválida APP_URL (ver .env.example).");
    return Response.json({ ok: false, motivo: "ERROR_CONFIGURACION" }, { status: 500, headers: SIN_CACHE });
  }
  if (!origenPermitido(request.headers.get("origin"), entorno.data.APP_URL)) {
    return Response.json({ ok: false, motivo: "ORIGEN_NO_PERMITIDO" }, { status: 403, headers: SIN_CACHE });
  }

  const r = await crearEspacio(request);
  if (!r.ok) return Response.json({ ok: false, motivo: r.motivo }, { status: r.estadoHttp, headers: SIN_CACHE });
  return Response.json({ ok: true, duenoId: r.duenoId }, { status: 200, headers: SIN_CACHE });
}
