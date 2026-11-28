import { describe, expect, it } from "vitest";
import { nombreComercioVisible } from "./comercio";

describe("nombreComercioVisible", () => {
  it.each([
    ["TIENDA DON JOSE", "Tienda Don Jose"],
    ["DROGUERIA SAN RAFAEL", "Drogueria San Rafael"],
    ["LICORERA LA 30", "Licorera La 30"],
    ["PANADERIA LA ESPIGA", "Panaderia La Espiga"],
    ["  TIENDA    DON   JOSE  ", "Tienda Don Jose"],
  ])("%j -> %j", (entrada, esperado) => {
    expect(nombreComercioVisible(entrada)).toBe(esperado);
  });

  it("quita comillas dobles, caracteres de control y marcas bidi", () => {
    const resultado = nombreComercioVisible('TIENDA "DON JOSE"‮');
    expect(resultado).toBe("Tienda Don Jose");
    expect(resultado).not.toMatch(/["\n‮]/);
  });

  it("quita saltos de línea sin dejar espacios ni caracteres de control", () => {
    const resultado = nombreComercioVisible("TIENDA\n DON JOSE");
    expect(resultado).toBe("Tienda Don Jose");
    expect(resultado).not.toMatch(/\p{Cc}/u);
  });

  it("recorta a 40 caracteres terminando en …", () => {
    const resultado = nombreComercioVisible("A".repeat(60));
    expect(Array.from(resultado)).toHaveLength(40);
    expect(resultado.endsWith("…")).toBe(true);
  });

  it("no añade tildes", () => {
    expect(nombreComercioVisible("PANADERIA JOSE")).toBe("Panaderia Jose");
  });
});
