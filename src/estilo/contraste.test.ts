import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { leerTokensDeColor, razonContraste } from "./contraste";

const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
const tokens = leerTokensDeColor(css);

const NEGRO = "#000000";
const BLANCO = "#ffffff";

function color(nombre: string): string {
  if (nombre.startsWith("#")) return nombre;
  const hex = tokens.get(nombre);
  if (!hex) throw new Error(`Falta el token --color-${nombre} en globals.css`);
  return hex;
}

type Par = { textos: string[]; fondos: string[]; minimo: number };

const pares: Par[] = [
  { textos: ["titular", "texto", "texto-suave", "aviso-texto"], fondos: ["noche", "carbon", "carbon-2"], minimo: 4.5 },
  { textos: ["aviso-texto"], fondos: ["aviso-fondo"], minimo: 4.5 },
  { textos: [NEGRO], fondos: ["titular", "menta"], minimo: 4.5 },
  { textos: [BLANCO], fondos: ["violeta", "violeta-2", "marca-700", "marca-800", "marca-900"], minimo: 4.5 },
  { textos: ["marca-900", "marca-950"], fondos: [BLANCO, "marca-50", "marca-100"], minimo: 4.5 },
  { textos: ["marca-50", "marca-100", "marca-200"], fondos: ["marca-900"], minimo: 4.5 },
  { textos: ["marca-800"], fondos: [BLANCO, "marca-50"], minimo: 4.5 },
  { textos: ["menta"], fondos: ["noche", "carbon"], minimo: 3 },
  { textos: ["marca-600"], fondos: [BLANCO, "marca-50"], minimo: 3 },
  // S-153 panel: texto sobre el hover de los botones teal-900 -> marca-800
  { textos: ["marca-100", BLANCO], fondos: ["marca-800"], minimo: 4.5 },
  // S-153 /demo/qr: boton primario (negro sobre blanco; hover marca-100), borde y hover del secundario (blanco al 10% sobre carbon = #313131)
  { textos: [NEGRO], fondos: ["marca-100"], minimo: 4.5 },
  { textos: ["titular", "texto"], fondos: ["#313131"], minimo: 4.5 },
  { textos: ["menta"], fondos: ["carbon"], minimo: 4.5 },
];

const casos = pares.flatMap((p) =>
  p.textos.flatMap((t) => p.fondos.map((f) => ({ t, f, minimo: p.minimo }))),
);

describe("tokens de color de globals.css", () => {
  it("define todos los tokens del contrato", () => {
    const requeridos = [
      "noche", "carbon", "carbon-2", "titular", "texto", "texto-suave",
      "violeta", "violeta-2", "menta", "menta-2", "lavanda", "lavanda-2",
      "plata", "aviso-fondo", "aviso-texto",
      ...[50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950].map((n) => `marca-${n}`),
    ];
    const faltan = requeridos.filter((n) => !tokens.has(n));
    expect(faltan).toEqual([]);
  });

  it("define el radio de tarjeta y la tipografia de marca", () => {
    expect(css).toMatch(/--radius-tarjeta:\s*20px\s*;/);
    expect(css).toMatch(/--font-marca:\s*var\(--font-inter\)/);
  });

  it.each(casos)("contraste $t sobre $f >= $minimo", ({ t, f, minimo }) => {
    expect(razonContraste(color(t), color(f))).toBeGreaterThanOrEqual(minimo);
  });
});

describe("razonContraste", () => {
  it("negro sobre blanco es 21", () => {
    expect(razonContraste(NEGRO, BLANCO)).toBeCloseTo(21, 5);
  });
});
