/**
 * `POST /api/verificacion/confirmar` (S-167): canjea el enlace y paga UNA vez
 * por `confirmarPago` (vía `src/verificacion/canjear.ts`). Pública: el token del
 * cuerpo es la autorización. Solo POST (los demás métodos reciben 405 de Next).
 */
import { confirmarEnlace } from '@/verificacion/canjear';
import { verificacionActiva } from '@/verificacion/interruptor';
import { depsReales, leerPeticion, responder } from '../comun';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(req: Request): Promise<Response> {
  const p = await leerPeticion(req);
  if ('rechazo' in p) return p.rechazo;
  if (!verificacionActiva()) return responder({ estado: 'desactivado' });
  try {
    return responder(await confirmarEnlace(p.token, depsReales()));
  } catch (e) {
    console.error(`[verificacion] fallo en la ruta de confirmar: ${e instanceof Error ? e.name : 'error'}`);
    return responder({ estado: 'error' });
  }
}
