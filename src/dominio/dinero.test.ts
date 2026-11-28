import { describe, expect, it } from "vitest";
import { formatoCop, formatoUsdc, leerMontoCop } from "./dinero";

describe("leerMontoCop", () => {
  it.each([
    ["35000", 35000],
    ["35.000", 35000],
    ["1.250.000", 1250000],
    ["35 mil", null],
    ["35,5", null],
    ["3.5000", null],
    ["-1", null],
    ["", null],
  ])("%j -> %j", (t, esperado) => {
    expect(leerMontoCop(t)).toBe(esperado);
  });
});

describe("formato", () => {
  it("formatoCop", () => {
    expect(formatoCop(35000)).toBe("$35.000");
    expect(formatoCop(500)).toBe("$500");
    expect(formatoCop(1250000)).toBe("$1.250.000");
  });
  it("formatoUsdc redondea hacia arriba", () => {
    expect(formatoUsdc(9_740_000)).toBe("9,74 USDC");
    expect(formatoUsdc(9_730_001)).toBe("9,74 USDC");
    expect(formatoUsdc(0)).toBe("0,00 USDC");
  });
});
