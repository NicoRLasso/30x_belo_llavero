/**
 * Detecta números escritos en palabras (es-CO) en un texto normalizado
 * (minúsculas, sin tildes, signos cambiados por espacios; el `$` se conserva).
 * Con límites de palabra para no rechazar "unas", "dosis" ni "ciencia".
 *
 * - Siempre caen: once en adelante, decenas, centenas, "mil", "millón",
 *   "lucas", "palos", "docena"\u2026
 * - Del cero al diez ("dos", "cinco") solo caen en contexto de dinero: tras
 *   `$` o seguidos de "mil", "millón", "pesos", "lucas", "palos"\u2026
 *   ("para los dos abuelos" pasa).
 * Es un apoyo contra cifras disfrazadas, no una defensa completa: el modelo
 * recibe la orden de escribir cifras solo con dígitos.
 */

const PEQUENOS = ['cero', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez'];
const ONCE_EN_ADELANTE = [
  'once', 'doce', 'trece', 'catorce', 'quince', 'dieciseis', 'diecisiete', 'dieciocho', 'diecinueve',
  'veinte', 'veintiun', 'veintiuno', 'veintiuna', 'veintidos', 'veintitres', 'veinticuatro', 'veinticinco',
  'veintiseis', 'veintisiete', 'veintiocho', 'veintinueve',
  'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa',
  'cien', 'ciento', 'doscientos', 'doscientas', 'trescientos', 'trescientas', 'cuatrocientos', 'cuatrocientas',
  'quinientos', 'quinientas', 'seiscientos', 'seiscientas', 'setecientos', 'setecientas', 'ochocientos',
  'ochocientas', 'novecientos', 'novecientas',
  'mil', 'millon', 'millones', 'billon', 'billones', 'docena', 'docenas', 'lucas', 'luca', 'palos', 'palo',
];
const DINERO = 'mil|millon|millones|pesos|peso|lucas|luca|palos|palo|cop|dolares|dolar|usd';

const SIEMPRE = new RegExp(`(?<![a-z0-9])(?:${ONCE_EN_ADELANTE.join('|')})(?![a-z0-9])`);
const PEQUENO_CON_DINERO = new RegExp(
  `(?<![a-z0-9])(?:${PEQUENOS.join('|')}|uno|una|un)\\s+(?:${DINERO})(?![a-z0-9])`,
);
const PEQUENO_TRAS_PESO = new RegExp(`\\$\\s*(?:${PEQUENOS.join('|')}|uno|una|un)(?![a-z0-9])`);
const PORCIENTO = /(?<![a-z0-9])(?:por\s+ciento|porcentaje)(?![a-z0-9])/;
/** Multiplicador en palabras tras una cifra: "186 000 por tres", "186 000 x dos" ("por una vez" pasa). */
const MULTIPLICADOR = new RegExp(`[0-9]\\s*(?:x|por)\\s+(?:${PEQUENOS.join('|')})(?![a-z0-9])`);

/** Devuelve la primera palabra-número encontrada o null. */
export function numeroEnPalabras(normalizado: string): string | null {
  const m =
    SIEMPRE.exec(normalizado) ??
    PEQUENO_CON_DINERO.exec(normalizado) ??
    PEQUENO_TRAS_PESO.exec(normalizado) ??
    PORCIENTO.exec(normalizado) ??
    MULTIPLICADOR.exec(normalizado);
  return m ? m[0] : null;
}
