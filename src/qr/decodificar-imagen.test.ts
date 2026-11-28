import { readFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { describe, expect, it, vi } from 'vitest';
import { MUESTRAS } from './muestras';

vi.mock('server-only', () => ({}));

const { decodificarQr } = await import('./decodificar-imagen');

const DIR = path.join(process.cwd(), 'public', 'qr-demo');

async function png(id: string): Promise<Uint8Array> {
  return new Uint8Array(await readFile(path.join(DIR, `${id}.png`)));
}
async function texto(id: string): Promise<string> {
  return (await readFile(path.join(DIR, `${id}.txt`), 'utf8')).trim();
}

/** "Foto" degradada: rotada, desenfocada, JPEG y de 1600 px, a partir de drogueria.png. */
async function foto(rotacion: number, calidad: number, desenfoque: number | null): Promise<Uint8Array> {
  let img = sharp(await png('drogueria'))
    .resize({ width: 1600 })
    .rotate(rotacion, { background: '#ffffff' });
  if (desenfoque !== null) img = img.blur(desenfoque);
  return new Uint8Array(await img.jpeg({ quality: calidad }).toBuffer());
}

describe('decodificarQr: PNG de muestra', () => {
  for (const m of MUESTRAS) {
    it(`devuelve la cadena exacta de ${m.id}`, async () => {
      const r = await decodificarQr(await png(m.id));
      expect(r.ok).toBe(true);
      if (r.ok) expect(r.cadena).toBe(await texto(m.id));
    });
  }
});

describe('decodificarQr: foto degradada', () => {
  it('lee drogueria rotada 8°, desenfoque 1, JPEG calidad 60, 1600 px', async () => {
    const r = await decodificarQr(await foto(8, 60, 1));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.cadena).toBe(await texto('drogueria'));
  });
});

describe('decodificarQr: entradas inválidas', () => {
  it('más de 5 MB devuelve DEMASIADO_GRANDE', async () => {
    const r = await decodificarQr(new Uint8Array(6 * 1024 * 1024));
    expect(r).toEqual({ ok: false, error: 'DEMASIADO_GRANDE' });
  });

  it('texto plano devuelve NO_ES_IMAGEN', async () => {
    const r = await decodificarQr(new TextEncoder().encode('esto no es una imagen'));
    expect(r).toEqual({ ok: false, error: 'NO_ES_IMAGEN' });
  });

  it('formato no admitido (GIF) devuelve NO_ES_IMAGEN', async () => {
    const gif = await sharp({ create: { width: 10, height: 10, channels: 3, background: '#fff' } })
      .gif()
      .toBuffer();
    expect(await decodificarQr(new Uint8Array(gif))).toEqual({ ok: false, error: 'NO_ES_IMAGEN' });
  });

  it('imagen blanca devuelve SIN_QR', async () => {
    const blanca = await sharp({
      create: { width: 600, height: 600, channels: 3, background: '#ffffff' },
    })
      .png()
      .toBuffer();
    expect(await decodificarQr(new Uint8Array(blanca))).toEqual({ ok: false, error: 'SIN_QR' });
  });

  it('imagen con demasiados píxeles devuelve DEMASIADO_GRANDE sin decodificarla', async () => {
    // 8000 x 8000 = 64 MP de un solo color: pesa pocos KB pero supera el límite de píxeles.
    const enorme = await sharp({
      create: { width: 8000, height: 8000, channels: 3, background: '#ffffff' },
    })
      .png({ compressionLevel: 9 })
      .toBuffer();
    expect(enorme.byteLength).toBeLessThan(5 * 1024 * 1024);
    expect(await decodificarQr(new Uint8Array(enorme))).toEqual({
      ok: false,
      error: 'DEMASIADO_GRANDE',
    });
  });
});
