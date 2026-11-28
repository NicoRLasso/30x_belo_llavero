/** Versión desplegada: permite saber si el despliegue ya tiene el último commit (plan §2.6). */
export const dynamic = 'force-dynamic';

export function GET(): Response {
  return Response.json({ commit: process.env.VERCEL_GIT_COMMIT_SHA ?? null });
}
