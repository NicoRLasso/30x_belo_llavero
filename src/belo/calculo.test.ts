import { describe, expect, it } from "vitest";
import { formatoUsdc } from "@/dominio/dinero";
import { calcularConversion, resolverSpread } from "./calculo";

describe("calcularConversion", () => {
  it("35.000 COP, ref 3.630,89, spread 0,01", () => {
    expect(calcularConversion(35_000, 3630.89, 0.01)).toEqual({
      tasaAplicada: 3594.58,
      usdcMicro: 9_736_882,
      costoConversionCop: 354,
    });
  });
  it("186.000 COP", () => {
    expect(calcularConversion(186_000, 3630.89, 0.01).usdcMicro).toBe(51_744_571);
  });
  it("medio centavo en la tasa aplicada se redondea hacia arriba (100,50 × 0,99 = 99,495 → 99,50)", () => {
    expect(calcularConversion(1_000, 100.5, 0.01).tasaAplicada).toBe(99.5);
  });
  it("rechaza montos no enteros o no positivos", () => {
    expect(() => calcularConversion(10.5, 3630.89, 0.01)).toThrow();
    expect(() => calcularConversion(0, 3630.89, 0.01)).toThrow();
  });
});

describe("formatoUsdc", () => {
  it("formatea con coma decimal", () => {
    expect(formatoUsdc(9_736_882)).toBe("9,74 USDC");
    expect(formatoUsdc(1_234_560_001)).toBe("1.234,57 USDC");
  });
});

describe("resolverSpread", () => {
  it("acepta 0 a 0,05 y cae a 0,01 con nota si no", () => {
    expect(resolverSpread("0.02")).toEqual({ spread: 0.02 });
    expect(resolverSpread("0").spread).toBe(0);
    for (const malo of [undefined, "", "abc", "0.2", "-1"]) {
      const r = resolverSpread(malo);
      expect(r.spread).toBe(0.01);
      expect(r.nota).toBeDefined();
    }
  });
});
