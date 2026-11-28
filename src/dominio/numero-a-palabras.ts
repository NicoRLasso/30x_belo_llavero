/**
 * Escribe un valor en pesos colombianos con palabras (es-CO), para que la
 * persona confirme el monto antes de pagar (S-131). Función pura.
 *
 * Solo acepta enteros seguros entre 1 y MAX_MONTO_TRANSACCION_COP; el resto
 * lanza RangeError.
 */
import { MAX_MONTO_TRANSACCION_COP } from "@/dominio/reglas";

const UNIDADES = ["", "un", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve"];
/** Índice 0 corresponde al 10; 21 es "veintiún" (apócope antes de "mil" y "pesos"). */
const DIEZ_A_VEINTINUEVE = [
  "diez", "once", "doce", "trece", "catorce", "quince", "dieciséis", "diecisiete", "dieciocho",
  "diecinueve", "veinte", "veintiún", "veintidós", "veintitrés", "veinticuatro", "veinticinco",
  "veintiséis", "veintisiete", "veintiocho", "veintinueve",
];
const DECENAS = ["", "", "", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa"];
const CENTENAS = [
  "", "ciento", "doscientos", "trescientos", "cuatrocientos", "quinientos", "seiscientos",
  "setecientos", "ochocientos", "novecientos",
];

/** 1 a 99. */
function menorDeCien(n: number): string {
  if (n < 10) return UNIDADES[n] ?? "";
  if (n < 30) return DIEZ_A_VEINTINUEVE[n - 10] ?? "";
  const decena = Math.floor(n / 10);
  const unidad = n % 10;
  const base = DECENAS[decena] ?? "";
  return unidad === 0 ? base : `${base} y ${UNIDADES[unidad]}`;
}

/** 1 a 999. "cien" solo para exactamente 100; "ciento" para 101 a 199. */
function menorDeMil(n: number): string {
  if (n === 100) return "cien";
  const centenas = Math.floor(n / 100);
  const resto = n % 100;
  const partes: string[] = [];
  if (centenas > 0) partes.push(CENTENAS[centenas] ?? "");
  if (resto > 0) partes.push(menorDeCien(resto));
  return partes.join(" ");
}

/**
 * @throws RangeError si `n` no es un entero seguro entre 1 y el máximo por transacción.
 */
export function pesosEnPalabras(n: number): string {
  if (!Number.isSafeInteger(n) || n < 1 || n > MAX_MONTO_TRANSACCION_COP) {
    throw new RangeError("Monto fuera de rango para escribir en palabras");
  }
  if (n === 1) return "un peso";

  const millones = Math.floor(n / 1_000_000);
  const miles = Math.floor((n % 1_000_000) / 1000);
  const unidades = n % 1000;

  const partes: string[] = [];
  if (millones > 0) {
    partes.push(millones === 1 ? "un millón" : `${menorDeMil(millones)} millones`);
  }
  if (miles > 0) {
    partes.push(miles === 1 ? "mil" : `${menorDeMil(miles)} mil`);
  }
  if (unidades > 0) partes.push(menorDeMil(unidades));

  const texto = partes.join(" ");
  const soloMillones = millones > 0 && miles === 0 && unidades === 0;
  return soloMillones ? `${texto} de pesos` : `${texto} pesos`;
}
