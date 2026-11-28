import { describe, expect, it } from "vitest";
import { buscarPalabrasProhibidas } from "@/dominio/palabras-prohibidas";
import {
  ENLACE_BELO,
  ENLACE_FINDEX,
  ENLACE_PORTAFOLIO,
  etiquetaCosto,
  etiquetaPagado,
  fuentesTarjeta,
  sinPagos,
  TEXTOS,
  textoPeriodo,
  textoSpread,
} from "./fuentes";

/** Todo texto fijo o generado que aparece en la tarjeta, para ambos periodos. */
function todosLosTextos(): string[] {
  return [
    ...Object.values(TEXTOS),
    etiquetaCosto(0.01),
    etiquetaPagado("Gloria", "mensual"),
    etiquetaPagado("Gloria", "semanal"),
    sinPagos("mensual"),
    sinPagos("semanal"),
    ...fuentesTarjeta().flatMap((f) => [f.texto, f.fuente]),
  ];
}

describe("textos de la tarjeta remesa", () => {
  it("ningún texto contiene palabras prohibidas", () => {
    for (const texto of todosLosTextos()) {
      expect(buscarPalabrasProhibidas(texto), texto).toEqual([]);
    }
  });

  it("no nombra a la Superfinanciera", () => {
    expect(todosLosTextos().join(" ")).not.toMatch(/superfinanciera/i);
  });

  it("el subtítulo aclara que no es una comparación de precios de Belo", () => {
    expect(TEXTOS.subtitulo).toContain("No es una comparación de precios de Belo");
  });

  it("el costo se presenta como supuesto con el porcentaje del spread recibido", () => {
    expect(etiquetaCosto(0.01)).toContain("supuesto de 1%");
    expect(etiquetaCosto(0.0115)).toContain("supuesto de 1,15%");
    expect(TEXTOS.notaCosto).toContain("no es un precio de Belo");
    expect(TEXTOS.notaCosto).toContain("ilustrativo");
  });

  it("la referencia de 4,96% se presenta como aproximación", () => {
    expect(TEXTOS.referenciaInicio).toContain("4,96%");
    expect(TEXTOS.referenciaInicio).toContain("como aproximación");
  });

  it("el periodo cambia la etiqueta y el texto de sin pagos", () => {
    expect(etiquetaPagado("Gloria", "mensual")).toBe("Gloria pagó este mes");
    expect(etiquetaPagado("Gloria", "semanal")).toBe("Gloria pagó esta semana");
    expect(sinPagos("semanal")).toContain("esta semana");
    expect(textoPeriodo("mensual")).toBe("este mes");
  });

  it("ninguna fuente presenta el spread de Belo como cifra sourced", () => {
    const belo = fuentesTarjeta().find((f) => f.enlace === ENLACE_BELO);
    expect(belo?.texto).toBe("Belo no publica su spread en su sitio.");
  });

  it("el dato de 4,96% lleva su fuente y la frase de fecha", () => {
    const fuente = fuentesTarjeta()[0];
    expect(fuente?.texto).toContain("4,96%");
    expect(fuente?.fuente).toContain("fecha del dato no indicada");
    expect(fuente?.enlace).toBe(ENLACE_PORTAFOLIO);
  });

  it("la fuente de 42,9% es el Global Findex", () => {
    const fuente = fuentesTarjeta()[2];
    expect(fuente?.texto).toContain("42,9%");
    expect(fuente?.fuente).toContain("FX.OWN.TOTL.ZS");
    expect(fuente?.enlace).toBe(ENLACE_FINDEX);
  });

  it("cada fuente tiene enlace https", () => {
    for (const f of fuentesTarjeta()) {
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
