import type { ReactNode } from "react";
import { CuartoAfuera, ORIGEN_AFUERA, PIES_PERSONA } from "./CuartoAfuera";
import { CuartoTienda, ORIGEN_TIENDA, PIES_SENORA } from "./CuartoTienda";
import { estilos as styles } from "./estilos";
import { Capa, Pixeles, proy, type Pix } from "./iso";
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

/** Alturas de cada escalón de la línea de plata (la llave animada sigue estos mismos puntos). */
export function puntosLinea(): readonly (readonly [number, number])[] {
  const tramos = Math.round((FIN.x - INICIO.x) / PASO);
  const pts: [number, number][] = [];
  for (let i = 0; i <= tramos; i++) {
    const t = i / tramos;
    pts.push([
      INICIO.x + i * PASO,
      Math.round(INICIO.y + (FIN.y - INICIO.y) * t - ARCO * 4 * t * (1 - t)),
    ]);
  }
  return pts;
}

/**
 * La línea de plata, partida en un tramo por escalón para poder dibujarla "a su paso" con CSS.
 * Cada tramo lleva su propio trazo de sombra, de plata y de brillo (con el guion continuo).
 */
function LineaPlata(): ReactNode {
  const pts = puntosLinea();
  let largo = 0;
  const tramos: ReactNode[] = [];
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1] ?? [0, 0];
    const [x1, y1] = pts[i] ?? [0, 0];
    const d = `M${x0} ${y0}H${x1}V${y1}`;
    tramos.push(
      <g key={i} className={styles[`tramo${i}`]}>
        <path d={d} transform="translate(0 2)" stroke={LINEA.sombra} strokeWidth={2} />
        <path d={d} stroke={LINEA.plata} strokeWidth={2} />
        <path
          d={d}
          transform="translate(0 -1)"
          stroke={LINEA.brillo}
          strokeWidth={1}
          strokeDasharray="3 12"
          strokeDashoffset={largo}
        />
      </g>,
    );
    largo += PASO + Math.abs(y1 - y0);
  }
  return (
    <g id="linea-plata" className={styles.linea} fill="none" strokeLinecap="butt" strokeLinejoin="miter">
      {tramos}
    </g>
  );
}

/** Colores de la línea, pensados para verse sobre un fondo claro y sobre uno oscuro. */
const LINEA = { sombra: "#4f5563", plata: "#9aa1af", brillo: "#ffffff" } as const;

/**
 * Base suave bajo cada cuarto: una losa lavanda con sombra, para que los dos cuartos se asienten
 * sobre un fondo claro. Es solo color translúcido: sobre un fondo oscuro casi no se nota.
 */
function Base(): ReactNode {
  const losa = (o: { ox: number; oy: number }, dy: number, fill: string): ReactNode => {
    const c = new Capa(o);
    const e = 10; // cuánto sobresale la losa del piso
    c.poli(fill, [
      proy(o, -e / 8, -e / 8, -dy),
      proy(o, 8 + e / 8, -e / 8, -dy),
      proy(o, 8 + e / 8, 8 + e / 8, -dy),
      proy(o, -e / 8, 8 + e / 8, -dy),
    ]);
    return c.render();
  };
  return (
    <g aria-hidden="true">
      {[ORIGEN_AFUERA, ORIGEN_TIENDA].map((o, i) => (
        <g key={i}>
          <g opacity={0.16}>{losa(o, 11, "#5d18d1")}</g>
          <g opacity={0.5}>{losa(o, 7, "#d9ccf6")}</g>
          <g opacity={0.9}>{losa(o, 4, "#ede7fb")}</g>
        </g>
      ))}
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
    <g className={styles.viaje}>
    <g id="llave-viajera" transform={`translate(${MONEDA.x} ${MONEDA.y})`}>
      <g className={styles.brillo}>
        <Pixeles
          r={[
            // halo de luz y estela que acompañan a la llave mientras viaja (ocultos en el cuadro final)
            ["#ffe9a8", 4, -3, 4, 18],
            ["#ffe9a8", -3, 4, 18, 4],
            ["#fff7d6", 5, -2, 2, 16],
            ["#fff7d6", -2, 5, 16, 2],
            ["#ffffff", -7, 5, 4, 2],
            ["#ffffff", -12, 6, 3, 2],
            ["#ffffff", -16, 5, 2, 2],
          ]}
        />
      </g>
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
      <g className={styles.pantallaMenta} transform={`translate(${PIES_SENORA[0]} ${PIES_SENORA[1]})`}>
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
      <g className={styles.burbuja}>
        <g transform={`translate(${PIES_SENORA[0] - 7} ${PIES_SENORA[1] - 60})`}>
          <Pixeles r={r} />
        </g>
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
      <Base />
      <CuartoAfuera />
      <CuartoTienda />
      <LineaPlata />
      <LlaveViajera />
      <VistoBueno />
    </svg>
  );
}
