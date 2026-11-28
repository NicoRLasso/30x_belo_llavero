import { describe, expect, it } from "vitest";
import { MAX_MONTO_TRANSACCION_COP } from "@/dominio/reglas";
import { pesosEnPalabras } from "./numero-a-palabras";

const TABLA: ReadonlyArray<readonly [number, string]> = [
  [1, "un peso"],
  [100, "cien pesos"],
  [101, "ciento un pesos"],
  [1_000, "mil pesos"],
  [18_500, "dieciocho mil quinientos pesos"],
  [21_000, "veintiún mil pesos"],
  [31_000, "treinta y un mil pesos"],
  [35_000, "treinta y cinco mil pesos"],
  [186_000, "ciento ochenta y seis mil pesos"],
  [200_000, "doscientos mil pesos"],
  [1_000_000, "un millón de pesos"],
  [2_000_000, "dos millones de pesos"],
  [2_500_000, "dos millones quinientos mil pesos"],
  [12_110_000, "doce millones ciento diez mil pesos"],
  [21_500, "veintiún mil quinientos pesos"],
  [101_000, "ciento un mil pesos"],
  [115_000, "ciento quince mil pesos"],
  [999_999, "novecientos noventa y nueve mil novecientos noventa y nueve pesos"],
  [1_001_000, "un millón mil pesos"],
  [1_100_000, "un millón cien mil pesos"],
];

/** Lector mínimo de palabras a número. Solo para probar la ida y vuelta; no va en src. */
const PALABRAS: Readonly<Record<string, number>> = {
  un: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9,
  diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciséis: 16,
  diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, veintiún: 21, veintidós: 22,
  veintitrés: 23, veinticuatro: 24, veinticinco: 25, veintiséis: 26, veintisiete: 27,
  veintiocho: 28, veintinueve: 29, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60,
  setenta: 70, ochenta: 80, noventa: 90, cien: 100, ciento: 100, doscientos: 200,
  trescientos: 300, cuatrocientos: 400, quinientos: 500, seiscientos: 600, setecientos: 700,
  ochocientos: 800, novecientos: 900,
};

function leer(texto: string): number {
  let total = 0;
  let actual = 0;
  for (const token of texto.split(" ")) {
    if (token === "de" || token === "y") continue;
    if (token === "pesos" || token === "peso") break;
    if (token === "millón" || token === "millones") {
      total += (actual || 1) * 1_000_000;
      actual = 0;
      continue;
    }
    if (token === "mil") {
      total += (actual || 1) * 1_000;
      actual = 0;
      continue;
    }
    const valor = PALABRAS[token];
    if (valor === undefined) throw new Error(`palabra desconocida: ${token}`);
    actual += valor;
  }
  return total + actual;
}

/** Generador determinista (mulberry32) para que la prueba sea reproducible. */
function generadorDeterminista(semilla: number): () => number {
  let estado = semilla;
  return () => {
    estado = (estado + 0x6d2b79f5) | 0;
    let t = Math.imul(estado ^ (estado >>> 15), 1 | estado);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("pesosEnPalabras", () => {
  it.each(TABLA)("%i -> %j", (n, esperado) => {
    expect(pesosEnPalabras(n)).toBe(esperado);
  });

  it.each([0, -1, 1.5, MAX_MONTO_TRANSACCION_COP + 1, Number.NaN])(
    "rechaza %s con RangeError",
    (n) => {
      expect(() => pesosEnPalabras(n)).toThrow(RangeError);
    },
  );

  it("ida y vuelta: leer(pesosEnPalabras(n)) === n para la tabla y 2.000 valores al azar", () => {
    const aleatorio = generadorDeterminista(20261129);
    const valores = [
      ...TABLA.map(([n]) => n),
      ...Array.from({ length: 2000 }, () => 1 + Math.floor(aleatorio() * MAX_MONTO_TRANSACCION_COP)),
    ];
    for (const n of valores) {
      const texto = pesosEnPalabras(n);
      expect(leer(texto), texto).toBe(n);
      expect(texto, texto).not.toMatch(/\d/);
      expect(texto, texto).not.toMatch(/ {2}/);
      expect(texto, texto).not.toMatch(/\by y\b/);
    }
  });
});
