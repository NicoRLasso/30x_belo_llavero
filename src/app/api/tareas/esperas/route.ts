/**
 * Barrido de esperas (S-145): `POST /api/tareas/esperas` con
 * `Authorization: Bearer <TAREAS_SECRET>`.
 *
 * - Sin `TAREAS_SECRET` (o con menos de 32 caracteres) → 503 y no se hace nada.
 * - Sin cabecera o con otro valor → 401 (comparación en tiempo constante).
 * - Correcto → 200 con `{ recordatorios, cierres }` (solo conteos).
 * - Si no se pudieron leer las esperas → 500 sin detalles.
 *
 * El cuerpo no se lee. Lo llama el disparador de S-147 cada minuto, o
 * `pnpm tareas:esperas` a mano. El secreto nunca se registra.
 */
import { createHash, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { crearClienteAdmin } from '@/datos/admin';
import { barrerEsperas, MAX_ESPERAS_POR_BARRIDO } from '@/esperas/barrido';
import { telegramTolerante } from '@/telegram/procesar';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
/** El barrido deja de empezar acciones a los 45 s (`PRESUPUESTO_MS`). */
export const maxDuration = 60;

const SecretoZ = z.string().min(32).max(512);

/** Resumen de longitud fija: compara en tiempo constante aunque las longitudes difieran. */
const resumen = (s: string): Buffer => createHash('sha256').update(s, 'utf8').digest();

function autorizado(cabecera: string | null, secreto: string): boolean {
  if (cabecera === null || cabecera.length > 1024) return false;
  const esperado = `Bearer ${secreto}`;
  return timingSafeEqual(resumen(cabecera), resumen(esperado)) && cabecera === esperado;
}

const json = (cuerpo: unknown, status: number): Response =>
  new Response(JSON.stringify(cuerpo), { status, headers: { 'content-type': 'application/json' } });

export async function POST(req: Request): Promise<Response> {
  const secreto = SecretoZ.safeParse(process.env.TAREAS_SECRET);
  if (!secreto.success) {
    console.error('[tareas/esperas] TAREAS_SECRET falta o tiene menos de 32 caracteres; no se hace nada');
    return json({ error: 'no_configurado' }, 503);
  }
  if (!autorizado(req.headers.get('authorization'), secreto.data)) {
    return json({ error: 'no_autorizado' }, 401);
  }

  try {
    const r = await barrerEsperas(
      { db: crearClienteAdmin(), telegram: telegramTolerante(), ahora: () => new Date() },
      { limite: MAX_ESPERAS_POR_BARRIDO },
    );
    return json({ recordatorios: r.recordatorios, cierres: r.cierres }, 200);
  } catch (e) {
    console.error(`[tareas/esperas] el barrido falló: ${e instanceof Error ? e.name : 'error'}`);
    return json({ error: 'fallo' }, 500);
  }
}
