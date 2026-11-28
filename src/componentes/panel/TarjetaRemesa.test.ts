import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { calcularComparativaRemesa, type MovimientoDelMes } from "@/comparativa/calculo";
import { ENLACE_BELO, ENLACE_FINDEX, ENLACE_PORTAFOLIO, sinPagos, TEXTOS } from "@/comparativa/fuentes";
import { buscarPalabrasProhibidas } from "@/dominio/palabras-prohibidas";
import type { Periodo } from "@/dominio/tipos";
import { TarjetaRemesa, type DatosTarjetaRemesa } from "./TarjetaRemesa";

const SALDO = 1_121_480_000;

function datos(movimientos: MovimientoDelMes[], periodo: Periodo = "mensual"): DatosTarjetaRemesa {
  return {
    nombreDueno: "Camilo Ríos",
    nombreLlave: "Gloria",
    periodo,
    comparativa: calcularComparativaRemesa(movimientos, SALDO),
    spread: 0.01,
  };
}

function html(d: DatosTarjetaRemesa | null | undefined): string {
  return renderToStaticMarkup(createElement(TarjetaRemesa, { datos: d }));
}

/** Texto visible: bloques separados por espacio; las etiquetas en línea (bdi, span) no añaden espacio. */
function visible(h: string): string {
  return h
    .replace(/<\/?(dl|dt|dd|p|li|ul|h2|section|div|a)\b[^>]*>/g, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const PAGOS_372 = [{ montoCop: 372_000, costoConversionCop: 3_720 }];
const PAGOS_593 = [
  { montoCop: 372_000, costoConversionCop: 3_720 },
  { montoCop: 35_000, costoConversionCop: 350 },
  { montoCop: 186_000, costoConversionCop: 1_860 },
];

describe("TarjetaRemesa", () => {
  it("sin datos no pinta nada", () => {
    expect(html(undefined)).toBe("");
    expect(html(null)).toBe("");
  });

  it("con 372.000 pagados: cifras, supuesto y referencia en lenguaje de supuesto", () => {
    const t = visible(html(datos(PAGOS_372)));
    expect(t).toContain(TEXTOS.titulo);
    expect(t).toContain("Gloria pagó este mes $372.000");
    expect(t).toContain("Sigue en dólares digitales");
    expect(t).toContain("1.121,48 USDC");
    expect(t).toContain("Es el saldo de Camilo Ríos.");
    expect(t).toContain("con un supuesto de 1%");
    expect(t).toContain("cerca de $3.700");
    expect(t).toContain("no es un precio de Belo");
    expect(t).toContain("ilustrativo");
    expect(t).toContain("como aproximación al total pagado, serían cerca de $18.500.");
    expect(t).toContain("No es una comparación de precios de Belo");
  });

  it("con 593.000 pagados (pasos 2 y 4): cerca de $5.900 y cerca de $29.400 como referencia", () => {
    const t = visible(html(datos(PAGOS_593)));
    expect(t).toContain("$593.000");
    expect(t).toContain("cerca de $5.900");
    expect(t).toContain("serían cerca de $29.400.");
  });

  it("el periodo semanal cambia la etiqueta y no dice 'este mes'", () => {
    const t = visible(html(datos(PAGOS_372, "semanal")));
    expect(t).toContain("Gloria pagó esta semana");
    expect(t).not.toContain("este mes");
  });

  it("sin pagos en el periodo muestra el texto de sin pagos y ninguna cifra en cero", () => {
    const h = html(datos([]));
    expect(visible(h)).toContain(sinPagos("mensual"));
    expect(visible(h)).not.toContain("cerca de");
    expect(h).not.toContain("<dl");
  });

  it("no contiene las frases de comparación de precios", () => {
    for (const d of [datos(PAGOS_372), datos(PAGOS_593), datos([]), datos(PAGOS_372, "semanal")]) {
      const t = visible(html(d));
      expect(t).not.toContain("habría costado");
      expect(t).not.toContain("Con Llavero costó");
    }
  });

  it("enlaza las tres fuentes y contiene la frase de fecha del dato", () => {
    const h = html(datos(PAGOS_372));
    expect(visible(h)).toContain("fecha del dato no indicada");
    expect(h).toContain(`href="${ENLACE_PORTAFOLIO}"`);
    expect(h).toContain(`href="${ENLACE_BELO}"`);
    expect(h).toContain(`href="${ENLACE_FINDEX}"`);
    expect(visible(h)).toContain("Belo no publica su spread en su sitio.");
  });

  it("nombres de llave y dueño van dentro de bdi", () => {
    const h = html(datos(PAGOS_372));
    expect(h).toContain("<bdi>Gloria</bdi>");
    expect(h).toContain("<bdi>Camilo Ríos</bdi>");
  });

  it("todo el texto visible pasa el filtro de palabras prohibidas", () => {
    for (const d of [datos(PAGOS_372), datos(PAGOS_593), datos([]), datos(PAGOS_372, "semanal")]) {
      expect(buscarPalabrasProhibidas(visible(html(d)))).toEqual([]);
    }
  });
});
