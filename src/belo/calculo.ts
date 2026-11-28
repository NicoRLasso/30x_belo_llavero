import { z } from "zod";

export const SPREAD_POR_DEFECTO = 0.01;
const SPREAD_MAXIMO = 0.05;

const esquemaSpread = z.coerce.number().min(0).max(SPREAD_MAXIMO);

/** Valida el spread; si falta o es inválido usa 0,01 y devuelve una nota. */
export function resolverSpread(crudo: string | number | undefined): {
  spread: number;
  nota?: string;
} {
  if (crudo === undefined || crudo === "") {
    return { spread: SPREAD_POR_DEFECTO, nota: "BELO_SPREAD_ILUSTRATIVO ausente: se usa 0,01" };
  }
  const r = esquemaSpread.safeParse(crudo);
  if (!r.success || !Number.isFinite(r.data)) {
    return {
      spread: SPREAD_POR_DEFECTO,
      nota: `BELO_SPREAD_ILUSTRATIVO inválido (${String(crudo)}): se usa 0,01`,
    };
  }
  return { spread: r.data };
}

export interface Conversion {
  tasaAplicada: number;
  usdcMicro: number;
  costoConversionCop: number;
}

/**
 * Cálculo puro con aritmética entera (centavos de COP por USD y BigInt),
 * sin coma flotante en el redondeo hacia arriba.
 * tasaAplicada = round2(ref × (1 − spread)); usdcMicro = ceil(montoCop / tasaAplicada × 1e6);
 * costoConversionCop = round(usdcMicro / 1e6 × ref − montoCop).
 */
export function calcularConversion(
  montoCop: number,
  tasaReferencia: number,
  spread: number,
): Conversion {
  if (!Number.isSafeInteger(montoCop) || montoCop <= 0) {
    throw new RangeError("montoCop debe ser un entero positivo");
  }
  const refCent = Math.round(tasaReferencia * 100);
  const spreadBps = Math.round(spread * 10_000); // spread en puntos base (entero)
  // Redondeo del centavo: mitades hacia arriba, con enteros.
  const aplicadaCent = Math.floor((refCent * (10_000 - spreadBps) + 5_000) / 10_000);
  if (refCent <= 0 || aplicadaCent <= 0) throw new RangeError("tasa inválida");

  const monto = BigInt(montoCop);
  const aplicada = BigInt(aplicadaCent);
  // usdcMicro = ceil(monto × 1e6 × 100 / aplicadaCent)
  const num = monto * BigInt(100_000_000);
  const usdc = (num + aplicada - BigInt(1)) / aplicada;
  // costo = round((usdc × refCent − monto × 1e8) / 1e8), mitades hacia arriba
  const diff = usdc * BigInt(refCent) - num;
  const costo = (diff + BigInt(50_000_000)) / BigInt(100_000_000);
  return {
    tasaAplicada: aplicadaCent / 100,
    usdcMicro: Number(usdc),
    costoConversionCop: Number(costo),
  };
}

/** 9736882 -> "9,74 USDC" (coma decimal, punto de miles). */
export function formatoUsdc(micro: number): string {
  const centavos = Math.round(micro / 10_000);
  const enteros = Math.floor(centavos / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const dec = (centavos % 100).toString().padStart(2, "0");
  return `${enteros},${dec} USDC`;
}
