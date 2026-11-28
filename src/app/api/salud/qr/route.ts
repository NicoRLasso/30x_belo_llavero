import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { decodificarQr } from '@/qr/decodificar-imagen';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Salud de la decodificación de QR (S-109): lee un PNG de muestra del disco y lo decodifica. */
export async function GET(): Promise<Response> {
  const base = path.join(process.cwd(), 'public', 'qr-demo');
  try {
    const [png, txt] = await Promise.all([
      readFile(path.join(base, 'don-jose.png')),
      readFile(path.join(base, 'don-jose.txt'), 'utf8'),
    ]);
    const r = await decodificarQr(new Uint8Array(png));
    if (!r.ok) return Response.json({ ok: false, error: r.error }, { status: 500 });
    return Response.json({ ok: true, ms: r.ms, coincide: r.cadena === txt.trim() });
  } catch {
    return Response.json({ ok: false, error: 'ARCHIVO_NO_DISPONIBLE' }, { status: 500 });
  }
}
