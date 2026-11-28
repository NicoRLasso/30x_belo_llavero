/**
 * Detecta números escritos en palabras (es-CO) en un texto ya normalizado
 * (minúsculas, sin tildes). Con límites de palabra para no rechazar "unas",
 * "dosis" ni "ciencia". Es un apoyo contra cifras disfrazadas, no una defensa
 * completa: el modelo recibe la orden de escribir cifras solo con dígitos.
 */

const UNIDADES = ['cero', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve'];
const ONCE_A_VEINTE = [
  'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciseis', 'diecisiete', 'dieciocho', 'diecinueve',
  'veinte', 'veintiun', 'veintiuno', 'veintiuna', 'veintidos', 'veintitres', 'veinticuatro', 'veinticinco',
  'veintiseis', 'veintisiete', 'veintiocho', 'veintinueve',
];
const DECENAS = ['treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
const CENTENAS = [
  'cien', 'ciento', 'doscientos', 'doscientas', 'trescientos', 'trescientas', 'cuatrocientos', 'cuatrocientas',
  'quinientos', 'quinientas', 'seiscientos', 'seiscientas', 'setecientos', 'setecientas', 'ochocientos',
  'ochocientas', 'novecientos', 'novecientas',
];
const GRANDES = ['mil', 'millon', 'millones', 'billon', 'billones', 'docena', 'docenas', 'lucas', 'luca', 'palos', 'palo'];

const SIMPLES = [...UNIDADES, ...ONCE_A_VEINTE, ...DECENAS, ...CENTENAS, ...GRANDES];
const PATRON_SIMPLE = new RegExp(`(?<![a-z0-9])(?:${SIMPLES.join('|')})(?![a-z0-9])`);
// "uno"/"una"/"un" solo cuentan si multiplican: "una luca" ya lo cubre GRANDES.
const PATRON_UNO = /(?<![a-z0-9])(?:uno|una|un)\s+(?:mil|millon|millones)(?![a-z0-9])/;
const PATRON_PORCIENTO = /(?<![a-z0-9])(?:por\s+ciento|porcentaje|mitad|medio|media)(?![a-z0-9])/;

/** Devuelve la primera palabra-número encontrada o null. `normalizado`: minúsculas y sin tildes. */
export function numeroEnPalabras(normalizado: string): string | null {
  const m = PATRON_UNO.exec(normalizado) ?? PATRON_SIMPLE.exec(normalizado) ?? PATRON_PORCIENTO.exec(normalizado);
  return m ? m[0] : null;
}
