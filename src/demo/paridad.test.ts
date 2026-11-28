/**
 * Paridad entre la siembra en SQL y `src/belo/calculo.ts`: los `usdc_micro` y
 * los costos de conversión que `sembrar_espacio` escribe como literales deben
 * ser los que calcula el código con la tasa fija de S-105, y las cifras deben
 * coincidir con el recorrido de la demo (00-recorrido-demo.md).
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { calcularConversion } from "@/belo/calculo";
import { MUESTRAS } from "@/qr/muestras";

const SQL = readFileSync(new URL("../../supabase/migrations/20261128000300_sembrar.sql", import.meta.url), "utf8");

const TASA_REFERENCIA = 3630.89;
const SPREAD = 0.01;

type PagoSql = {
  quien: string;
  orden: number;
  comercioLlave: string;
  comercioNombre: string;
  categoria: string;
  montoCop: number;
  usdcMicro: number;
  costoCop: number;
};

function leerPagos(): PagoSql[] {
  const fila =
    /\('(gloria|marta)',\s*(\d+),\s*'([^']+)',\s*'([^']+)',\s*'[^']+',\s*'([^']+)',\s*'\d+',\s*(\d+)::bigint,\s*(\d+)::bigint,\s*(\d+)::bigint\)/g;
  return [...SQL.matchAll(fila)].map((m) => ({
    quien: m[1] ?? "",
    orden: Number(m[2]),
    comercioLlave: m[3] ?? "",
    comercioNombre: m[4] ?? "",
    categoria: m[5] ?? "",
    montoCop: Number(m[6]),
    usdcMicro: Number(m[7]),
    costoCop: Number(m[8]),
  }));
}

const pagos = leerPagos();

describe("paridad de la siembra con calculo.ts", () => {
  it("lee los 7 pagos de ejemplo del SQL", () => {
    expect(pagos).toHaveLength(7);
  });

  it.each(pagos.map((p) => [p.orden, p] as const))("pago %i: usdc_micro y costo coinciden con calcularConversion", (_orden, p) => {
    const c = calcularConversion(p.montoCop, TASA_REFERENCIA, SPREAD);
    expect(c.tasaAplicada).toBe(3594.58);
    expect(p.usdcMicro).toBe(c.usdcMicro);
    expect(p.costoCop).toBe(c.costoConversionCop);
  });

  it("la tasa de referencia, la aplicada y el spread del SQL son los de S-105", () => {
    expect(SQL).toContain("3630.8900, 3594.5800, 0.0100");
    expect(SQL).toContain("r.usdc_micro, 3594.5800,");
  });

  it("Gloria suma 372.000 en 5 pagos y Tía Marta 90.000 en 2", () => {
    const gloria = pagos.filter((p) => p.quien === "gloria");
    const marta = pagos.filter((p) => p.quien === "marta");
    expect(gloria).toHaveLength(5);
    expect(gloria.reduce((s, p) => s + p.montoCop, 0)).toBe(372_000);
    expect(marta).toHaveLength(2);
    expect(marta.reduce((s, p) => s + p.montoCop, 0)).toBe(90_000);
  });

  it("ningún pago de ejemplo supera el tope de su llave ni el cupo del mes", () => {
    for (const p of pagos.filter((x) => x.quien === "gloria")) expect(p.montoCop).toBeLessThanOrEqual(150_000);
    for (const p of pagos.filter((x) => x.quien === "marta")) expect(p.montoCop).toBeLessThanOrEqual(80_000);
    expect(372_000).toBeLessThanOrEqual(800_000);
  });

  it("Gloria queda con margen en el límite diario (max_pagos_dia = 10)", () => {
    expect(SQL).toMatch(/array\['mercado', 'salud', 'servicios', 'transporte'\], 10,/);
  });

  it("el saldo sembrado es 1.250 USDC menos lo convertido (cerca de 1.121 USDC)", () => {
    const convertido = pagos.reduce((s, p) => s + p.usdcMicro, 0);
    const saldoMicro = 1_250_000_000 - convertido;
    expect(saldoMicro).toBe(1_121_473_158);
    expect(Math.round(saldoMicro / 1_000_000)).toBe(1121);
  });

  it("el cupo restante de Gloria con el pago de la demo (35.000) es 393.000", () => {
    expect(800_000 - 372_000 - 35_000).toBe(393_000);
    const c = calcularConversion(35_000, TASA_REFERENCIA, SPREAD);
    expect(c.usdcMicro).toBe(9_736_882); // "9,74 USDC" del paso 2
    expect(c.costoConversionCop).toBe(354); // "$354" del paso 2
  });

  it("Tienda Don José queda pagada y Droguería San Rafael no", () => {
    const don = MUESTRAS.find((m) => m.id === "don-jose");
    const drogueria = MUESTRAS.find((m) => m.id === "drogueria");
    expect(don?.campos.llave.valor).toBe("DEMO0000001");
    expect(drogueria?.campos.llave.valor).toBe("DEMO0000002");
    const gloria = pagos.filter((p) => p.quien === "gloria");
    expect(gloria.filter((p) => p.comercioLlave === don?.campos.llave.valor)).toHaveLength(2);
    expect(pagos.some((p) => p.comercioLlave === drogueria?.campos.llave.valor)).toBe(false);
  });

  it("las llaves de comercio del SQL que son de muestra coinciden con src/qr/muestras.ts", () => {
    const deMuestra = new Map(MUESTRAS.map((m) => [m.campos.llave.valor, m.campos.nombreComercio]));
    for (const p of pagos) {
      const nombre = deMuestra.get(p.comercioLlave);
      if (nombre !== undefined) {
        expect(nombre.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "")).toBe(
          p.comercioNombre.toLowerCase().normalize("NFD").replace(/\p{M}/gu, ""),
        );
      }
    }
  });
});
