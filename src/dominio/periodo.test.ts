import { describe, expect, it } from "vitest";
import { inicioDia, inicioPeriodo } from "./periodo";

const iso = (d: Date) => d.toISOString();

describe("inicioPeriodo / inicioDia (hora de Colombia, UTC-5)", () => {
  it("31-dic 23:30 en Colombia (01-ene 04:30Z) sigue en diciembre", () => {
    const ahora = new Date("2027-01-01T04:30:00Z");
    expect(iso(inicioPeriodo("mensual", ahora))).toBe("2026-12-01T05:00:00.000Z");
    expect(iso(inicioDia(ahora))).toBe("2026-12-31T05:00:00.000Z");
  });
  it("01-ene 00:00 en Colombia ya es enero", () => {
    const ahora = new Date("2027-01-01T05:00:00Z");
    expect(iso(inicioPeriodo("mensual", ahora))).toBe("2027-01-01T05:00:00.000Z");
  });
  it("domingo 23:59 pertenece a la semana que empezó el lunes anterior", () => {
    // domingo 2026-11-29 23:59 Colombia = 2026-11-30 04:59Z
    const ahora = new Date("2026-11-30T04:59:00Z");
    expect(iso(inicioPeriodo("semanal", ahora))).toBe("2026-11-23T05:00:00.000Z");
  });
  it("lunes 00:00 inicia semana nueva", () => {
    const ahora = new Date("2026-11-30T05:00:00Z");
    expect(iso(inicioPeriodo("semanal", ahora))).toBe("2026-11-30T05:00:00.000Z");
  });
  it("semanal cruza el cambio de mes", () => {
    // miércoles 2026-12-02 12:00 Colombia
    const ahora = new Date("2026-12-02T17:00:00Z");
    expect(iso(inicioPeriodo("semanal", ahora))).toBe("2026-11-30T05:00:00.000Z");
  });
});
