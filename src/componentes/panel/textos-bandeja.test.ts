import { describe, expect, it } from "vitest";
import {
  limiteMinimo,
  puedeSubirLimite,
  textoMotivo,
  textoResultado,
  textoSubirLimite,
} from "./textos-bandeja";

const D = { topePagoCop: 150_000, cupoCop: 800_000, periodo: "mensual" as const, maxPagosDia: 5, categoria: null };

describe("textos de la bandeja", () => {
  it("los motivos llevan las cifras de los datos", () => {
    expect(textoMotivo("supera_tope", D)).toBe("Pasa su tope por pago de $150.000.");
    expect(textoMotivo("supera_cupo", D)).toBe("Pasa su cupo mensual de $800.000.");
    expect(textoMotivo("categoria_no_permitida", { ...D, categoria: "licores" })).toContain("Licores");
    expect(textoMotivo("max_pagos_dia", D)).toContain("5 pagos");
  });

  it("solo se sube el límite si todos los motivos son de monto", () => {
    expect(puedeSubirLimite(["supera_tope"])).toBe(true);
    expect(puedeSubirLimite(["supera_tope", "supera_cupo"])).toBe(true);
    expect(puedeSubirLimite(["supera_tope", "categoria_no_permitida"])).toBe(false);
    expect(puedeSubirLimite([])).toBe(false);
  });

  it("el mínimo es uno más que el límite actual de lo que se sube", () => {
    expect(limiteMinimo(["supera_tope"], D)).toBe(150_001);
    expect(limiteMinimo(["supera_cupo"], D)).toBe(800_001);
    expect(limiteMinimo(["supera_tope", "supera_cupo"], D)).toBe(800_001);
  });

  it("describe qué cambia al subir el límite", () => {
    expect(textoSubirLimite(["supera_tope"], D, 200_000)).toBe("El tope por pago pasa de $150.000 a $200.000.");
    expect(textoSubirLimite(["supera_cupo"], D, 900_000)).toBe("El cupo mensual pasa de $800.000 a $900.000.");
  });

  it("el resultado nombra a la persona y la cifra", () => {
    expect(textoResultado("aprobada_una_vez", "Gloria", 185_000, null)).toContain("$185.000");
    expect(textoResultado("limite_subido", "Gloria", 185_000, 200_000)).toContain("$200.000");
    expect(textoResultado("rechazada", "Gloria", null, null)).toContain("Gloria");
  });
});
