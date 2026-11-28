/**
 * Imagen candidata a QR (`ctx.imagen`) o cadena de QR pegada como texto
 * (`ctx.texto`) (S-114). La foto se lee en el servidor con `decodificarQr`
 * (jsQR); NUNCA se envía a un modelo ni se guarda. Después de S-114 solo
 * S-124 toca este archivo. Firma fija: `(ctx, deps) => Promise<void>`.
 */
import 'server-only';
import { proponerDesdeCadena } from '@/pagos/proponer';
import { decodificarQr } from '@/qr/decodificar-imagen';
import { descargarArchivo } from '../cliente';
import type { ContextoBot, DepsBot } from '../contexto';
import {
  MENSAJE_FOTO_NO_DESCARGADA,
  MENSAJE_FOTO_PESADA,
  MENSAJE_NO_ES_IMAGEN,
  MENSAJE_SIN_QR,
} from '../plantillas/pago';

const MAX_BYTES = 5_000_000;

export async function manejarImagen(ctx: ContextoBot, deps: DepsBot): Promise<void> {
  const { llave, imagen } = ctx;
  if (!llave || !imagen) return;
  if (imagen.bytes !== undefined && imagen.bytes > MAX_BYTES) {
    await deps.telegram.enviar(ctx.chatId, MENSAJE_FOTO_PESADA);
    return;
  }

  let bytes: Uint8Array;
  try {
    bytes = await descargarArchivo(imagen.fileId, MAX_BYTES);
  } catch (e) {
    console.error(`[foto] no se pudo descargar la imagen: ${e instanceof Error ? e.name : 'error'}`);
    await deps.telegram.enviar(ctx.chatId, MENSAJE_FOTO_NO_DESCARGADA);
    return;
  }

  const lectura = await decodificarQr(bytes);
  if (!lectura.ok) {
    const texto =
      lectura.error === 'DEMASIADO_GRANDE'
        ? MENSAJE_FOTO_PESADA
        : lectura.error === 'NO_ES_IMAGEN'
          ? MENSAJE_NO_ES_IMAGEN
          : MENSAJE_SIN_QR;
    await deps.telegram.enviar(ctx.chatId, texto);
    return;
  }

  await proponerDesdeCadena(
    { chatId: ctx.chatId, llave, cadena: lectura.cadena, textoPersona: ctx.mensaje?.caption ?? null },
    deps,
  );
}

export async function manejarCodigo(ctx: ContextoBot, deps: DepsBot): Promise<void> {
  const { llave, texto } = ctx;
  if (!llave || texto === null) return;
  // El texto pegado es el QR mismo: no es "texto de la persona".
  await proponerDesdeCadena({ chatId: ctx.chatId, llave, cadena: texto, textoPersona: null }, deps);
}
