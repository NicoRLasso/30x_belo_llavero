/**
 * `pnpm tareas:esperas [-- --url <base>]` (S-145): llama una vez al barrido de
 * esperas (`POST /api/tareas/esperas`) con TAREAS_SECRET de `.env.local` e
 * imprime los conteos. Sirve para probar sin el disparador de S-147. La URL
 * base sale de `--url` o de APP_URL (por ejemplo http://localhost:3000).
 * Nunca imprime el secreto ni la respuesta cruda.
 */
import { parseArgs } from 'node:util';
import { z } from 'zod';

const USO = 'Uso: pnpm tareas:esperas [-- --url <base>]';

function salir(mensaje: string): never {
  console.error(mensaje);
  process.exit(1);
}

function argumentos(): { url?: string } {
  const args = process.argv.slice(2).filter((a, i) => !(i === 0 && a === '--'));
  try {
    return parseArgs({ args, strict: true, allowPositionals: false, options: { url: { type: 'string' } } }).values;
  } catch {
    salir(USO);
  }
}

const Entorno = z.object({
  secreto: z
    .string({ error: 'TAREAS_SECRET falta (defínelo en .env.local)' })
    .min(32, 'TAREAS_SECRET tiene menos de 32 caracteres'),
  base: z.url({ protocol: /^https?$/, error: 'la URL base (--url o APP_URL) falta o no es http(s)' }),
});

const Respuesta = z.object({ recordatorios: z.number().int().min(0), cierres: z.number().int().min(0) });

async function main(): Promise<void> {
  const args = argumentos();
  const e = Entorno.safeParse({ secreto: process.env.TAREAS_SECRET, base: args.url ?? process.env.APP_URL });
  if (!e.success) salir(e.error.issues.map((i) => i.message).join('; '));

  const url = new URL('/api/tareas/esperas', e.data.base);
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { authorization: `Bearer ${e.data.secreto}`, 'content-type': 'application/json' },
      body: '{}',
      signal: AbortSignal.timeout(60_000),
    });
  } catch {
    salir(`No se pudo llamar a ${url.origin}${url.pathname}.`);
  }
  if (!res.ok) salir(`HTTP ${res.status}`);
  const cuerpo = Respuesta.safeParse(await res.json().catch(() => null));
  if (!cuerpo.success) salir(`HTTP ${res.status}, respuesta inesperada`);
  console.log(`HTTP ${res.status} · recordatorios: ${cuerpo.data.recordatorios} · cierres: ${cuerpo.data.cierres}`);
}

void main();
