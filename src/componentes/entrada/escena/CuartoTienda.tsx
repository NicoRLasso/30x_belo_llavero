import type { ReactNode } from "react";
import { Capa, Pixeles, proy, type Origen, type Pix } from "./iso";
import { CALIDO, tono } from "./paleta";
import { Senora, Tendero } from "./personajes";
import { estilos as styles } from "./estilos";

/** Cuarto B, "En una tienda de barrio, en Colombia": cálido, iluminado, con mostrador y QR. */
export const ORIGEN_TIENDA: Origen = { ox: 244, oy: 97 };
const o = ORIGEN_TIENDA;
const N = 8;
const H = 64;
const SOMBRA = tono(CALIDO.sueloA, -0.3);

function Estructura(): ReactNode {
  const c = new Capa(o);
  c.planoY(tono(CALIDO.sueloA, -0.55), N, 0, N, -6, 0).planoX(tono(CALIDO.sueloA, -0.7), N, 0, N, -6, 0);
  c.planoX(CALIDO.paredIzq, 0, 0, N, 0, H).planoY(CALIDO.paredDer, 0, 0, N, 0, H);
  c.planoX(CALIDO.maderaOscura, 0, 0, N, H - 2, H).planoY(CALIDO.madera, 0, 0, N, H - 2, H);
  c.planoX(tono(CALIDO.paredIzq, -0.35), 0, 0, N, 0, 4).planoY(tono(CALIDO.paredDer, -0.35), 0, 0, N, 0, 4);
  return c.render();
}

function Piso(): ReactNode {
  const c = new Capa(o);
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      c.suelo((i + j) % 2 === 0 ? CALIDO.sueloA : CALIDO.sueloB, i, i + 1, j, j + 1);
    }
  }
  return c.render(true);
}

/** Letrero "TIENDA" dibujado con rectángulos (letras de 3 x 5 celdas de 2 px, sin fuentes). */
const LETRAS: Record<string, readonly string[]> = {
  T: ["111", "010", "010", "010", "010"],
  I: ["111", "010", "010", "010", "111"],
  E: ["111", "100", "110", "100", "111"],
  N: ["1001", "1101", "1011", "1001", "1001"],
  D: ["110", "101", "101", "101", "110"],
  A: ["010", "101", "111", "101", "101"],
};

function Letrero(): ReactNode {
  const c = new Capa(o);
  // tablero de madera y marco claro sobre la pared derecha
  c.planoY(CALIDO.maderaClara, 0, 0.45, 7.55, 46, 62.5).planoY(CALIDO.maderaOscura, 0, 0.7, 7.3, 48, 60.5);
  // luces del marco: las pares y las impares van aparte para que se alternen en la animación
  const bombillos = [new Capa(o), new Capa(o)];
  for (let k = 0; k < 8; k++) {
    const [lx, ly] = proy(o, 0.8 + k * 0.85, 0, 61.5);
    bombillos[k % 2]?.rect(CALIDO.luz, lx, ly, 2, 2);
  }
  // letras, columna a columna (cada columna baja 1 px por cada 2 px a la derecha)
  let col = 0;
  const [x0, y0] = proy(o, 0.9, 0, 59);
  for (const letra of "TIENDA") {
    const filas = LETRAS[letra];
    if (!filas) continue;
    const ancho = filas[0]?.length ?? 0;
    for (let cx = 0; cx < ancho; cx++) {
      let r = 0;
      while (r < 5) {
        if (filas[r]?.[cx] === "1") {
          let largo = 1;
          while (r + largo < 5 && filas[r + largo]?.[cx] === "1") largo++;
          c.rect(CALIDO.crema, x0 + (col + cx) * 2, y0 + col + cx + r * 2, 2, largo * 2);
          r += largo;
        } else r++;
      }
    }
    col += ancho + 1;
  }
  return (
    <>
      {c.render()}
      <g className={styles.bombillosA}>{bombillos[0]?.render()}</g>
      <g className={styles.bombillosB}>{bombillos[1]?.render()}</g>
    </>
  );
}

function Estantes(): ReactNode {
  const c = new Capa(o);
  const colores = [CALIDO.rojo, CALIDO.amarillo, CALIDO.verde, CALIDO.azul, CALIDO.naranja, CALIDO.crema];
  const altos = [9, 7, 10, 8, 6, 9];
  c.planoX(tono(CALIDO.maderaOscura, -0.3), 0, 0.5, 4.9, 12, 49);
  [14, 29, 44].forEach((z, fila) => {
    c.caja(0, 0.5, z - 2, 1.1, 4.4, 2, CALIDO.maderaClara);
    for (let k = 0; k < 6; k++) {
      const y = 0.7 + k * 0.7;
      const h = altos[(k + fila * 2) % 6] ?? 8;
      c.caja(0.25, y, z, 0.55, 0.5, h, colores[(k + fila * 2) % 6] ?? CALIDO.rojo);
    }
  });
  return c.render();
}

function Nevera(): ReactNode {
  const c = new Capa(o);
  c.caja(6.3, 0.2, 0, 1.5, 1.4, 36, "#e9edf2");
  c.planoY(CALIDO.vidrio, 1.6, 6.5, 7.6, 4, 32);
  for (const [z, color] of [[10, CALIDO.rojo], [18, CALIDO.verde], [26, CALIDO.amarillo]] as const) {
    c.planoY(color, 1.6, 6.7, 7.4, z, z + 4);
  }
  c.planoY("#6a7585", 1.6, 6.5, 7.6, 32, 33);
  return c.render();
}

const QR: readonly string[] = [
  "111.1.111",
  "101...101",
  "111.1.111",
  ".1.11.1.1",
  "1..1.11..",
  ".1.1..1.1",
  "111.11.1.",
  "101.1.1.1",
  "111..11.1",
];

function CartelQr({ x, y }: { x: number; y: number }): ReactNode {
  const filas: Pix[] = [];
  QR.forEach((fila, r) => {
    for (let k = 0; k < fila.length; k++) {
      if (fila[k] === "1") filas.push(["#111111", 2 + k * 2, 2 + r * 2, 2, 2]);
    }
  });
  return (
    <g id="cartel-qr" transform={`translate(${x} ${y})`}>
      <Pixeles r={[["#8a8f99", 8, 21, 6, 4]]} />
      <g id="qr-tienda" className={styles.qr}>
        <Pixeles r={[["#2b1b14", -1, -1, 24, 24], ["#f6f1e4", 0, 0, 22, 22], ...filas]} />
      </g>
    </g>
  );
}

function Mostrador(): ReactNode {
  const c = new Capa(o);
  c.caja(1.5, 3, 0, 6.3, 1.2, 18, CALIDO.madera);
  c.caja(1.4, 2.9, 18, 6.5, 1.4, 2, CALIDO.maderaClara);
  // franja decorativa del frente
  c.planoY(CALIDO.maderaOscura, 4.2, 1.7, 7.6, 8, 10);
  // caja registradora
  c.caja(5.1, 3.1, 20, 0.9, 0.9, 3, "#3a3a46").caja(5.2, 3.2, 23, 0.7, 0.5, 2.5, "#4b4b5c");
  const [rx, ry] = c.pt(5.55, 4.0, 26);
  c.rect("#9ad9c0", rx - 2, ry - 1, 3, 2);
  return c.render();
}

function Canasta(): ReactNode {
  const c = new Capa(o);
  c.caja(6.4, 3.1, 20, 1.2, 1, 5, "#b58a4a");
  c.planoY(tono("#b58a4a", -0.3), 4.1, 6.4, 7.6, 21, 22);
  const frutas: [number, number, number, string][] = [
    [6.55, 3.3, 27, CALIDO.rojo], [6.9, 3.2, 28, CALIDO.naranja], [7.2, 3.4, 27, CALIDO.verde],
    [6.8, 3.65, 28, CALIDO.amarillo], [7.15, 3.7, 28, CALIDO.rojo], [6.6, 3.7, 27, CALIDO.verde],
  ];
  for (const [x, y, z, color] of frutas) {
    const [px, py] = c.pt(x, y, z);
    c.rect(color, px - 2, py - 2, 4, 4).rect(tono(color, -0.3), px - 2, py + 1, 4, 1);
  }
  return c.render();
}

function Cajones(): ReactNode {
  const c = new Capa(o);
  c.caja(5.5, 5.7, 0, 1.3, 1.3, 7, CALIDO.maderaClara);
  const frutas: [number, number, string][] = [
    [5.7, 5.9, CALIDO.naranja], [6.1, 5.9, CALIDO.naranja], [5.8, 6.3, CALIDO.naranja],
    [6.2, 6.4, CALIDO.verde], [6.5, 6.1, CALIDO.verde],
  ];
  for (const [x, y, color] of frutas) {
    const [px, py] = c.pt(x, y, 8);
    c.rect(color, px - 2, py - 2, 4, 3);
  }
  // costal de granos
  c.caja(7.1, 6.0, 0, 0.9, 1.1, 8, "#d8c08a");
  return c.render();
}

/** Donde pisa la señora, en coordenadas del dibujo. */
export const PIES_SENORA = proy(o, 1.2, 6.4, 0);

export function CuartoTienda(): ReactNode {
  const [sx, sy] = PIES_SENORA;
  const [tx, ty] = proy(o, 4.6, 1.6, 0);
  const [qx, qy] = proy(o, 2.2, 3.7, 22);
  return (
    <g id="tienda">
      <Estructura />
      <Piso />
      <Letrero />
      <Estantes />
      <Nevera />
      <Tendero x={tx} y={ty} sombra={SOMBRA} />
      <Mostrador />
      <Canasta />
      <CartelQr x={qx - 11} y={qy - 22} />
      <Senora x={sx} y={sy} sombra={SOMBRA} />
      <Cajones />
    </g>
  );
}
