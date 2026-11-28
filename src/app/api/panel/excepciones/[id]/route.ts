/**
 * POST /api/panel/excepciones/[id] (S-118): el dueño resuelve una solicitud de
 * excepción pendiente: `aprobar_una_vez`, `subir_limite` o `rechazar`.
 *
 * El espacio sale SOLO de `exigirDueno()`; el id de la URL es la solicitud y se
 * busca dentro de ese espacio (otro espacio: 404, igual que si no existiera).
 * No ejecuta ningún pago: aprobar solo le habilita el botón Pagar a la persona.
 *
 * Respuestas: 200 `{ ok, estado, aviso }` · 400 cuerpo inválido, `ACCION_NO_PERMITIDA`,
 * `LIMITE_INVALIDO` (+ minimoCop, maximoCop) o `NO_ALCANZA` (+ minimoCop) ·
 * 401 sin sesión · 403 origen ajeno · 404 no es del dueño o no existe ·
 * 409 ya resuelta.
 */
import { exigirDueno, NoAutorizado } from '@/auth/servidor';
import { crearClienteAdmin } from '@/datos/admin';
import { CuerpoResolucion, resolverExcepcion } from '@/excepciones/resolver';
import { origenPermitido } from '@/espacios/crear';
import { telegramTolerante } from '@/telegram/procesar';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

const SIN_CACHE = { 'Cache-Control': 'private, no-store' } as const;
const MAX_CUERPO = 1_000;

function responder(cuerpo: Record<string, unknown>, status: number): Response {
  return Response.json(cuerpo, { status, headers: SIN_CACHE });
}

export async function POST(request: Request, contexto: { params: Promise<{ id: string }> }): Promise<Response> {
  let duenoId: string;
  try {
    ({ duenoId } = await exigirDueno());
  } catch (e) {
    if (e instanceof NoAutorizado) return responder({ ok: false, motivo: 'NO_AUTORIZADO' }, 401);
    console.error('[excepciones] No se pudo validar la sesión.');
    return responder({ ok: false, motivo: 'ERROR_SESION' }, 500);
  }

  // Defensa contra peticiones de otro sitio con la cookie del dueño.
  const appUrl = z.url({ protocol: /^https?$/ }).safeParse(process.env.APP_URL);
  if (!appUrl.success) {
    console.error('[excepciones] Falta o es inválida APP_URL (ver .env.example).');
    return responder({ ok: false, motivo: 'ERROR_CONFIGURACION' }, 500);
  }
  if (!origenPermitido(request.headers.get('origin'), appUrl.data)) {
    return responder({ ok: false, motivo: 'ORIGEN_NO_PERMITIDO' }, 403);
  }

  const texto = await request.text();
  if (texto.length > MAX_CUERPO) return responder({ ok: false, motivo: 'CUERPO_INVALIDO' }, 400);
  let crudo: unknown;
  try {
    crudo = JSON.parse(texto);
  } catch {
    return responder({ ok: false, motivo: 'CUERPO_INVALIDO' }, 400);
  }
  const cuerpo = CuerpoResolucion.safeParse(crudo);
  if (!cuerpo.success) return responder({ ok: false, motivo: 'CUERPO_INVALIDO' }, 400);

  const { id } = await contexto.params;
  try {
    const r = await resolverExcepcion(
      { duenoId, solicitudId: id, cuerpo: cuerpo.data },
      { db: crearClienteAdmin(), telegram: telegramTolerante(), ahora: () => new Date() },
    );
    switch (r.tipo) {
      case 'ok':
        return responder({ ok: true, estado: r.estado, aviso: r.aviso }, 200);
      case 'no_encontrada':
        return responder({ ok: false, motivo: 'NO_ENCONTRADA' }, 404);
      case 'ya_resuelta':
        return responder({ ok: false, motivo: 'YA_RESUELTA' }, 409);
      case 'invalido':
        if (r.motivo === 'NO_ALCANZA') return responder({ ok: false, motivo: r.motivo, minimoCop: r.minimoCop }, 400);
        if (r.motivo === 'LIMITE_INVALIDO') {
          return responder({ ok: false, motivo: r.motivo, minimoCop: r.minimoCop, maximoCop: r.maximoCop }, 400);
        }
        return responder({ ok: false, motivo: r.motivo }, 400);
    }
  } catch (e) {
    console.error(`[excepciones] No se pudo resolver: ${e instanceof Error ? e.name : 'error'}`);
    return responder({ ok: false, motivo: 'ERROR_RESOLUCION' }, 500);
  }
}
