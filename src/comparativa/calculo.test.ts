import { describe, expect, it } from "vitest";
import { calcularComparativaRemesa, COSTO_REMESA_EE_UU_COLOMBIA } from "./calculo";

describe("calcularComparativaRemesa", () => {
  it("usa la tasa de remesa del 4,96%", () => {
    expect(COSTO_REMESA_EE_UU_COLOMBIA).toBe(0.0496);
  });

  it("con 372.000 pagados da una remesa de 18.451", () => {
    const r = calcularComparativaRemesa([{ montoCop: 372_000, costoConversionCop: 3_720 }], 1_121_000_000);
    expect(r.pagadoCop).toBe(372_000);
    expect(r.costoRemesaCop).toBe(18_451);
    expect(r.costoLlaveroCop).toBe(3_720);
    expect(r.cantidadPagos).toBe(1);
  });

  it("con 593.000 pagados da una remesa de 29.413 y suma los costos registrados", () => {
    const r = calcularComparativaRemesa(
      [
        { montoCop: 372_000, costoConversionCop: 3_720 },
        { montoCop: 35_000, costoConversionCop: 350 },
        { montoCop: 186_000, costoConversionCop: 1_860 },
      ],
      1_121_000_000,
    );
    expect(r.pagadoCop).toBe(593_000);
    expect(r.costoRemesaCop).toBe(29_413);
    expect(r.costoLlaveroCop).toBe(5_930);
    expect(r.cantidadPagos).toBe(3);
  });

  it("el saldo USDC pasa tal cual a siguenEnDolaresMicro", () => {
    const r = calcularComparativaRemesa([], 1_121_500_000);
    expect(r.siguenEnDolaresMicro).toBe(1_121_500_000);
  });

  it("sin movimientos todo queda en cero", () => {
    expect(calcularComparativaRemesa([], 0)).toEqual({
      cantidadPagos: 0,
      pagadoCop: 0,
      costoLlaveroCop: 0,
      costoRemesaCop: 0,
      siguenEnDolaresMicro: 0,
    });
  });
});
