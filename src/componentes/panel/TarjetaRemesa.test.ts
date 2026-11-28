import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { calcularComparativaRemesa, type MovimientoDelMes } from "@/comparativa/calculo";
import { ENLACE_BELO, ENLACE_FINDEX, ENLACE_PORTAFOLIO, TEXTOS } from "@/comparativa/fuentes";
import { buscarPalabrasProhibidas } from "@/dominio/palabras-prohibidas";
import { TarjetaRemesa, type DatosTarjetaRemesa } from "./TarjetaRemesa";

const SALDO = 1_121_480_000;

function datos(movimientos: MovimientoDelMes[]): DatosTarjetaRemesa {
  return {
    nombreDueno: "Camilo Ríos",
    nombreLlave: "Gloria",
    comparativa: calcularComparativaRemesa(movimientos, SALDO),
    spread: 0.01,
  };
}

function html(d: DatosTarjetaRemesa | null | undefined): string {
  return renderToStaticMarkup(createElement(TarjetaRemesa, { datos: d }));
}

describe("TarjetaRemesa", () => {
  it("sin datos no pinta nada", () => {
    expect(html(undefined)).toBe("");
    expect(html(null)).toBe("");
  });

  it("con 372.000 pagados: remesa cerca de $18.500 y costo registrado cerca de $3.700", () => {
    const h = html(datos([{ montoCop: 372_000, costoConversionCop: 3_720 }]));
    expect(h).toContain(TEXTOS.titulo);
    expect(h).toContain("Gloria pagó este mes");
    expect(h).toContain("$372.000");
    expect(h).toContain("cerca de $18.500");
    expect(h).toContain("cerca de $3.700");
    expect(h).toContain("ilustrativo");
    expect(h).toContain("sigue en dólares de");
  });

  it("con 593.000 pagados (pasos 2 y 4): cerca de $29.400 y cerca de $5.900", () => {
    const h = html(
      datos([
        { montoCop: 372_000, costoConversionCop: 3_720 },
        { montoCop: 35_000, costoConversionCop: 350 },
        { montoCop: 186_000, costoConversionCop: 1_860 },
      ]),
    );
    expect(h).toContain("$593.000");
    expect(h).toContain("cerca de $29.400");
    expect(h).toContain("cerca de $5.900");
  });

  it("sin pagos en el periodo muestra el texto de sin pagos y ninguna cifra en cero", () => {
    const h = html(datos([]));
    expect(h).toContain(TEXTOS.sinPagos);
    expect(h).not.toContain("cerca de");
    expect(h).not.toContain("<dl");
  });

  it("enlaza las tres fuentes y contiene la frase de fecha del dato", () => {
    const h = html(datos([{ montoCop: 372_000, costoConversionCop: 3_720 }]));
    expect(h).toContain("fecha del dato no indicada");
    expect(h).toContain(`href="${ENLACE_PORTAFOLIO}"`);
    expect(h).toContain(`href="${ENLACE_BELO}"`);
    expect(h).toContain(`href="${ENLACE_FINDEX}"`);
  });

  it("el HTML pintado no contiene palabras prohibidas en su texto", () => {
    const h = html(datos([{ montoCop: 372_000, costoConversionCop: 3_720 }]));
    const textoVisible = h.replace(/<[^>]+>/g, " ");
    expect(buscarPalabrasProhibidas(textoVisible)).toEqual([]);
  });
});
