import type { Categoria } from '@/dominio/tipos';
import { limpiarEntrada, consultarModelo } from './cliente';
import { esquemaComparacion, esquemaIntencion, type Intencion } from './esquemas';
import { PROMPT_COMPARADOR, PROMPT_INTERPRETE } from './prompts';

export type { Intencion } from './esquemas';

/** Convierte el texto de la persona en una intención de la lista cerrada, o null si la IA no responde bien. */
export async function interpretar(texto: string): Promise<{ intencion: Intencion } | null> {
  const resultado = await consultarModelo({
    esquema: esquemaIntencion,
    sistema: PROMPT_INTERPRETE,
    usuario: `<mensaje>${limpiarEntrada(texto)}</mensaje>`,
  });
  return resultado ? { intencion: resultado.intencion } : null;
}

/** Compara lo que la persona dice que paga con el comercio y la categoría del QR. Null si la IA falla. */
export async function compararConQr(p: {
  texto: string;
  comercio: string;
  categoriaQr: Categoria;
}): Promise<{ coincide: 'si' | 'no' | 'no_se_sabe'; categoriaMencionada: Categoria | null } | null> {
  const resultado = await consultarModelo({
    esquema: esquemaComparacion,
    sistema: PROMPT_COMPARADOR,
    usuario: [
      `<comercio>${limpiarEntrada(p.comercio)}</comercio>`,
      `<categoria_qr>${p.categoriaQr}</categoria_qr>`,
      `<mensaje>${limpiarEntrada(p.texto)}</mensaje>`,
    ].join('\n'),
  });
  return resultado
    ? { coincide: resultado.coincide, categoriaMencionada: resultado.categoria_mencionada }
    : null;
}
