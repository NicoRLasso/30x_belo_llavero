import { describe, expect, it } from "vitest";
import { buscarPalabrasProhibidas } from "@/dominio/palabras-prohibidas";
import { ENLACE_BELO, ENLACE_FINDEX, ENLACE_PORTAFOLIO, fuentesTarjeta, TEXTOS, textoSpread } from "./fuentes";

const SPREAD = 0.01;

/** Todo texto fijo visible en la tarjeta, incluidas las fuentes. */
function todosLosTextos(): string[] {
  return [...Object.values(TEXTOS), ...fuentesTarjeta(SPREAD).flatMap((f) => [f.texto, f.fuente])];
}

describe("textos de la tarjeta remesa", () => {
  it("ningún texto fijo contiene palabras prohibidas", () => {
    for (const texto of todosLosTextos()) {
      expect(buscarPalabrasProhibidas(texto), texto).toEqual([]);
    }
  });

  it("no nombra a la Superfinanciera (la TRM no aparece en esta tarjeta)", () => {
    expect(todosLosTextos().join(" ")).not.toMatch(/superfinanciera/i);
  });

  it("el dato de 4,96% lleva su fuente y la frase de fecha", () => {
    const fuente = fuentesTarjeta(SPREAD)[0];
    expect(fuente?.texto).toContain("4,96%");
    expect(fuente?.fuente).toContain("fecha del dato no indicada");
    expect(fuente?.enlace).toBe(ENLACE_PORTAFOLIO);
  });

  it("el costo de Llavero se marca como ilustrativo con el spread usado", () => {
    const fuente = fuentesTarjeta(SPREAD)[1];
    expect(fuente?.texto).toContain("ilustrativo");
    expect(fuente?.texto).toContain("usa 1%");
    expect(fuente?.enlace).toBe(ENLACE_BELO);
  });

  it("la fuente de 42,9% es el Global Findex", () => {
    const fuente = fuentesTarjeta(SPREAD)[2];
    expect(fuente?.texto).toContain("42,9%");
    expect(fuente?.fuente).toContain("FX.OWN.TOTL.ZS");
    expect(fuente?.enlace).toBe(ENLACE_FINDEX);
  });

  it("cada fuente tiene enlace https", () => {
    for (const f of fuentesTarjeta(SPREAD)) {
      expect(f.enlace.startsWith("https://")).toBe(true);
    }
  });
});

describe("textoSpread", () => {
  it.each([
    [0.01, "1"],
    [0.0115, "1,15"],
    [0.02, "2"],
  ])("%s -> %s", (entrada, esperado) => {
    expect(textoSpread(entrada)).toBe(esperado);
  });
});
