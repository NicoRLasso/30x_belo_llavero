import { describe, expect, it } from "vitest";
import {
  ESPERA_VISIBLE_MIN,
  minutosEnEspera,
  puedeSubirLimite,
  rangoLimite,
  textoEspera,
  textoLimiteInvalido,
  textoNoAlcanza,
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

  it("solo se sube el límite con un motivo de monto, no con los dos", () => {
    expect(puedeSubirLimite(["supera_tope"])).toBe(true);
    expect(puedeSubirLimite(["supera_cupo"])).toBe(true);
    expect(puedeSubirLimite(["supera_tope", "supera_cupo"])).toBe(false);
    expect(puedeSubirLimite(["supera_tope", "categoria_no_permitida"])).toBe(false);
    expect(puedeSubirLimite([])).toBe(false);
  });

  it("rango por tope: del pago al cupo actual", () => {
    const d = { ...D, montoCop: 186_000, gastadoPeriodoCop: 300_000 };
    expect(rangoLimite(["supera_tope"], d)).toEqual({ minimo: 186_000, maximo: 800_000 });
  });

  it("rango por cupo: de gastado + pago al máximo", () => {
    const d = { ...D, montoCop: 35_000, gastadoPeriodoCop: 780_000 };
    expect(rangoLimite(["supera_cupo"], d)).toEqual({ minimo: 815_000, maximo: 5_000_000 });
  });

  it("sin rango cuando no se puede subir el límite", () => {
    const d = { ...D, montoCop: 186_000, gastadoPeriodoCop: 0 };
    expect(rangoLimite(["supera_tope", "supera_cupo"], d)).toBeNull();
    expect(rangoLimite(["sin_categoria"], d)).toBeNull();
  });

  it("la espera se resalta desde los 5 minutos: 4 no, 5 y 6 sí", () => {
    const ahora = Date.parse("2026-11-28T15:00:00Z");
    const hace = (min: number) => new Date(ahora - min * 60_000).toISOString();
    expect(ESPERA_VISIBLE_MIN).toBe(5);
    expect(minutosEnEspera(hace(4), ahora)).toBeNull();
    expect(minutosEnEspera(hace(4.9), ahora)).toBeNull();
    expect(minutosEnEspera(hace(5), ahora)).toBe(5);
    expect(minutosEnEspera(hace(6), ahora)).toBe(6);
    expect(minutosEnEspera("no es fecha", ahora)).toBeNull();
    expect(minutosEnEspera(hace(10), 0)).toBeNull();
    expect(textoEspera("Gloria", 6)).toBe("Gloria espera tu respuesta hace 6 min");
  });

  it("los errores del servidor llevan las cifras que manda", () => {
    expect(textoNoAlcanza(815_000)).toBe("Con ese valor el pago todavía no cabe. Necesita al menos $815.000.");
    expect(textoLimiteInvalido(815_000, 5_000_000)).toBe(
      "Ese valor no sirve: tiene que estar entre $815.000 y $5.000.000.",
    );
    expect(textoNoAlcanza(null)).not.toContain("null");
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
