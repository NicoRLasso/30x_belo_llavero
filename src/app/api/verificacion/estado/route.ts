/**
 * `POST /api/verificacion/estado` (S-167): estado del enlace para la página
 * `/verificar`. Solo lectura. Pública: el token del cuerpo es la autorización.
 * Solo POST (los demás métodos reciben 405 de Next).
 */
import { consultarEnlace } from '@/verificacion/canjear';
import { verificacionActiva } from '@/verificacion/interruptor';
import { depsReales, leerPeticion, responder } from '../comun';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request): Promise<Response> {
  const p = await leerPeticion(req);
  if ('rechazo' in p) return p.rechazo;
  if (!verificacionActiva()) return responder({ estado: 'desactivado' });
  try {
    return responder(await consultarEnlace(p.token, depsReales()));
  } catch (e) {
    console.error(`[verificacion] fallo en la ruta de estado: ${e instanceof Error ? e.name : 'error'}`);
    return responder({ estado: 'invalido' });
  }
}
