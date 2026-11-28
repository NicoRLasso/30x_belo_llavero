/**
 * Imagen candidata a QR (`ctx.imagen`) o cadena de QR pegada como texto
 * (`ctx.texto`). Stubs de S-112: los reemplaza S-114 (y después S-124).
 * Para descargar la imagen, importar `descargarArchivo` de `../cliente`.
 * Firma fija: `(ctx, deps) => Promise<void>`.
 */
import type { ContextoBot, DepsBot } from '../contexto';

export async function manejarImagen(ctx: ContextoBot, deps: DepsBot): Promise<void> {
  await deps.telegram.enviar(ctx.chatId, 'En construcción.');
}

export async function manejarCodigo(ctx: ContextoBot, deps: DepsBot): Promise<void> {
  await deps.telegram.enviar(ctx.chatId, 'En construcción.');
}
