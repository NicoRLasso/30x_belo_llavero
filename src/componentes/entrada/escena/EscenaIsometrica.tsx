import type { ReactNode } from "react";
import { CuartoAfuera, PIES_PERSONA } from "./CuartoAfuera";
import { CuartoTienda, PIES_SENORA } from "./CuartoTienda";
import { Pixeles, type Pix } from "./iso";
import { CALIDO, MARCA } from "./paleta";

/**
 * Escena isométrica quieta (S-151): un cuarto de noche en otro país, una tienda de barrio en
 * Colombia y, entre los dos, la línea de plata por donde viajó la llave. Muestra el cuadro final:
 * la línea completa, la llave junto al celular de la señora y el visto bueno encendido.
 *
 * Es un componente de servidor, sin JavaScript. El SVG es decorativo (`aria-hidden`): el texto
 * alternativo vive en el `<figure>` de `Escena.tsx`. Los `id` de los grupos son estables para que
 * S-152 los anime solo con CSS: cuarto-afuera, persona-afuera, celular-afuera, linea-plata,
 * llave-viajera (con llave dentro), tienda, tendero, tendero-brazo, senora, celular-tienda,
 * cartel-qr (con qr-tienda dentro) y visto-bueno.
 */

/** Extremos de la línea de plata (celular de la persona de afuera y llave junto a la señora). */
const INICIO = { x: PIES_PERSONA[0] + 13, y: PIES_PERSONA[1] - 27 } as const;
const FIN = { x: PIES_SENORA[0] - 24, y: PIES_SENORA[1] - 33 } as const;
/** Esquina de la moneda: queda pegada al celular de la señora. */
const MONEDA = { x: PIES_SENORA[0] - 24, y: PIES_SENORA[1] - 39 } as const;
const PASO = 3; // ancho de cada escalón de píxeles
const ARCO = 14; // cuánto sube el centro de la línea

function trazoEscalonado(): string {
  const tramos = Math.round((FIN.x - INICIO.x) / PASO);
  const ys: number[] = [];
  for (let i = 0; i <= tramos; i++) {
    const t = i / tramos;
    ys.push(Math.round(INICIO.y + (FIN.y - INICIO.y) * t - ARCO * 4 * t * (1 - t)));
  }
  let d = `M${INICIO.x} ${ys[0]}`;
  for (let i = 1; i <= tramos; i++) d += `H${INICIO.x + i * PASO}V${ys[i]}`;
  return d;
}

function LineaPlata(): ReactNode {
  const d = trazoEscalonado();
  return (
    <g id="linea-plata" fill="none" strokeLinecap="butt" strokeLinejoin="miter">
      <path d={d} transform="translate(0 2)" stroke="#6f7480" strokeWidth={2} />
      <path d={d} stroke={MARCA.plata} strokeWidth={2} />
      <path d={d} transform="translate(0 -1)" stroke="#e6e9ef" strokeWidth={1} strokeDasharray="3 12" />
    </g>
  );
}

const MONEDA_FILAS = [4, 8, 10, 12, 12, 12, 12, 12, 12, 10, 8, 4];

function monedaPixeles(): Pix[] {
  const r: Pix[] = [];
  MONEDA_FILAS.forEach((ancho, i) => {
    r.push([CALIDO.amarillo, (12 - ancho) / 2, i, ancho, 1]);
  });
  // borde inferior más oscuro para dar volumen
  r.push(["#b8861c", 3, 11, 6, 1], ["#b8861c", 1, 8, 1, 2], ["#b8861c", 10, 8, 1, 2]);
  return r;
}

function LlaveViajera(): ReactNode {
  return (
    <g id="llave-viajera" transform={`translate(${MONEDA.x} ${MONEDA.y})`}>
      <Pixeles r={monedaPixeles()} />
      <g id="llave">
        <Pixeles
          r={[
            // aro, hueco, caña y dientes de la llave
            [MARCA.violeta, 2, 4, 4, 4],
            [CALIDO.amarillo, 3, 5, 2, 2],
            [MARCA.violeta, 6, 5, 4, 2],
            [MARCA.violeta, 8, 7, 1, 2],
            [MARCA.violeta, 10, 7, 1, 2],
          ]}
        />
      </g>
    </g>
  );
}

const CHECK: readonly (readonly [number, number])[] = [
  [3, 7], [4, 8], [5, 9], [6, 8], [7, 7], [8, 6], [9, 5], [10, 4],
];
const BURBUJA_FILAS = [6, 10, 12, 14, 14, 14, 14, 14, 14, 14, 14, 12, 10, 6];

function VistoBueno(): ReactNode {
  const r: Pix[] = [];
  BURBUJA_FILAS.forEach((ancho, i) => r.push([MARCA.menta, (14 - ancho) / 2, i, ancho, 1]));
  // colita de la burbuja
  r.push([MARCA.menta, 5, 14, 4, 1], [MARCA.menta, 6, 15, 2, 1]);
  for (const [x, y] of CHECK) r.push([MARCA.noche, x, y, 2, 2]);
  return (
    <g id="visto-bueno">
      {/* pantalla del celular de la señora: el visto bueno en menta */}
      <g transform={`translate(${PIES_SENORA[0]} ${PIES_SENORA[1]})`}>
        <Pixeles
          r={[
            [MARCA.menta, -9, -30, 5, 8],
            [MARCA.noche, -8, -27, 1, 1],
            [MARCA.noche, -7, -26, 1, 1],
            [MARCA.noche, -6, -28, 1, 1],
          ]}
        />
      </g>
      {/* burbuja con el visto bueno sobre la cabeza de la señora */}
      <g transform={`translate(${PIES_SENORA[0] - 7} ${PIES_SENORA[1] - 60})`}>
        <Pixeles r={r} />
      </g>
    </g>
  );
}

export function EscenaIsometrica({ className }: { className?: string }): ReactNode {
  return (
    <svg
      viewBox="0 0 320 200"
      aria-hidden="true"
      focusable="false"
      shapeRendering="crispEdges"
      className={className}
      style={{ display: "block", width: "100%", height: "100%" }}
    >
      <CuartoAfuera />
      <CuartoTienda />
      <LineaPlata />
      <LlaveViajera />
      <VistoBueno />
    </svg>
  );
}
