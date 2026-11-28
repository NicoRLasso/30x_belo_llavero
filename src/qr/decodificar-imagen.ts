import 'server-only';
import jsQR from 'jsqr';
import sharp from 'sharp';

export type ErrorImagen = 'DEMASIADO_GRANDE' | 'NO_ES_IMAGEN' | 'SIN_QR';

export type ResultadoDecodificacion =
  | { ok: true; cadena: string; ms: number }
  | { ok: false; error: ErrorImagen };

/** Tamaño máximo de la foto en bytes (5 MB). */
const MAX_BYTES = 5 * 1024 * 1024;
/** Píxeles máximos de la imagen de entrada: protege contra bombas de descompresión. */
const MAX_PIXELES = 40_000_000;
/** Tiempo máximo de todo el proceso, en milisegundos. */
const MAX_MS = 8_000;
/** Solo se aceptan estos formatos, detectados por el contenido y no por el nombre. */
const FORMATOS_ADMITIDOS = new Set(['jpeg', 'png']);

class ErrorInterno extends Error {
  constructor(readonly codigo: ErrorImagen) {
    super(codigo);
  }
}

function claseDeError(e: unknown): ErrorImagen {
  if (e instanceof ErrorInterno) return e.codigo;
  // sharp rechaza por límite de píxeles con un mensaje que lo menciona.
  if (e instanceof Error && /pixel limit/i.test(e.message)) return 'DEMASIADO_GRANDE';
  return 'NO_ES_IMAGEN';
}

async function aPixeles(
  bytes: Uint8Array,
  ancho: number,
): Promise<{ data: Uint8ClampedArray; width: number; height: number }> {
  const { data, info } = await sharp(bytes, { limitInputPixels: MAX_PIXELES, failOn: 'error' })
    .rotate()
    .resize({ width: ancho, withoutEnlargement: true })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data: new Uint8ClampedArray(data), width: info.width, height: info.height };
}

async function procesar(bytes: Uint8Array): Promise<string> {
  let formato: string | undefined;
  try {
    const meta = await sharp(bytes, { limitInputPixels: MAX_PIXELES }).metadata();
    formato = meta.format;
    if ((meta.width ?? 0) * (meta.height ?? 0) > MAX_PIXELES) {
      throw new ErrorInterno('DEMASIADO_GRANDE');
    }
  } catch (e) {
    throw new ErrorInterno(claseDeError(e));
  }
  if (formato === undefined || !FORMATOS_ADMITIDOS.has(formato)) {
    throw new ErrorInterno('NO_ES_IMAGEN');
  }

  const intentos: ReadonlyArray<{ ancho: number; inversion: 'dontInvert' | 'attemptBoth' }> = [
    { ancho: 1200, inversion: 'dontInvert' },
    { ancho: 800, inversion: 'attemptBoth' },
  ];
  for (const { ancho, inversion } of intentos) {
    let px: { data: Uint8ClampedArray; width: number; height: number };
    try {
      px = await aPixeles(bytes, ancho);
    } catch (e) {
      throw new ErrorInterno(claseDeError(e));
    }
    const codigo = jsQR(px.data, px.width, px.height, { inversionAttempts: inversion });
    if (codigo !== null && codigo.data.length > 0) return codigo.data;
  }
  throw new ErrorInterno('SIN_QR');
}

/**
 * Convierte los bytes de una foto (JPEG o PNG) en la cadena del QR.
 * La imagen solo vive en memoria durante la llamada: no se guarda, no se
 * registra y no se envía a ningún modelo de IA.
 */
export async function decodificarQr(bytes: Uint8Array): Promise<ResultadoDecodificacion> {
  if (bytes.byteLength > MAX_BYTES) return { ok: false, error: 'DEMASIADO_GRANDE' };
  const inicio = performance.now();
  let temporizador: ReturnType<typeof setTimeout> | undefined;
  const limite = new Promise<never>((_, rechazar) => {
    temporizador = setTimeout(() => rechazar(new ErrorInterno('SIN_QR')), MAX_MS);
  });
  try {
    const cadena = await Promise.race([procesar(bytes), limite]);
    return { ok: true, cadena, ms: Math.round(performance.now() - inicio) };
  } catch (e) {
    return { ok: false, error: claseDeError(e) };
  } finally {
    clearTimeout(temporizador);
  }
}
