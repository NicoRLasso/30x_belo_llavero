/**
 * Genera los cuatro QR de muestra de la demo en public/qr-demo/:
 * <id>.png (nivel de corrección M, 800 px, margen 4) y <id>.txt con la cadena.
 * Uso: pnpm demo:qr
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import QRCode from 'qrcode';
import { leerQrBreB } from '../src/qr/brebe';
import { MUESTRAS, cadenaMuestra } from '../src/qr/muestras';

const DESTINO = path.resolve(process.cwd(), 'public', 'qr-demo');

async function main(): Promise<void> {
  await mkdir(DESTINO, { recursive: true });
  for (const muestra of MUESTRAS) {
    const cadena = cadenaMuestra(muestra);
    const lectura = leerQrBreB(cadena);
    if (!lectura.ok) {
      throw new Error(`La muestra ${muestra.id} no se lee: ${lectura.error} (${lectura.detalle})`);
    }
    await QRCode.toFile(path.join(DESTINO, `${muestra.id}.png`), cadena, {
      type: 'png',
      errorCorrectionLevel: 'M',
      width: 800,
      margin: 4,
    });
    await writeFile(path.join(DESTINO, `${muestra.id}.txt`), cadena, 'utf8');
    console.log(`${muestra.id}: ${cadena.length} caracteres`);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
