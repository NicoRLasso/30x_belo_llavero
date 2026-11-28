import type { ReactNode } from "react";
import { Capa, proy, type Origen } from "./iso";
import { FRIO, MARCA, tono } from "./paleta";
import { PersonaAfuera, SillaAfuera } from "./personajes";
import { estilos as styles } from "./estilos";

/** Cuarto A, "Desde otro país": de noche, frío, con la ciudad en la ventana. */
export const ORIGEN_AFUERA: Origen = { ox: 76, oy: 97 };
const o = ORIGEN_AFUERA;
const N = 8; // casillas por lado
const H = 64; // alto de las paredes

function Estructura(): ReactNode {
  const c = new Capa(o);
  // losa del piso (el borde que se ve por delante)
  c.planoY(tono(FRIO.sueloA, -0.5), N, 0, N, -6, 0).planoX(tono(FRIO.sueloA, -0.7), N, 0, N, -6, 0);
  // paredes
  c.planoX(FRIO.muroIzq, 0, 0, N, 0, H).planoY(FRIO.muroDer, 0, 0, N, 0, H);
  // remate claro arriba y zócalo abajo
  c.planoX(FRIO.borde, 0, 0, N, H - 2, H).planoY(tono(FRIO.borde, 0.15), 0, 0, N, H - 2, H);
  c.planoX(tono(FRIO.muroIzq, -0.4), 0, 0, N, 0, 4).planoY(tono(FRIO.muroDer, -0.4), 0, 0, N, 0, 4);
  return c.render();
}

function Piso(): ReactNode {
  const c = new Capa(o);
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      c.suelo((i + j) % 2 === 0 ? FRIO.sueloA : FRIO.sueloB, i, i + 1, j, j + 1);
    }
  }
  // alfombra violeta en el centro
  c.suelo(tono(MARCA.violeta, -0.45), 2.5, 6, 3.5, 6.5).suelo(tono(MARCA.violeta, -0.3), 3, 5.5, 4, 6);
  return c.render(true);
}

function Ventana(): ReactNode {
  const c = new Capa(o);
  const y0 = 1.25;
  const y1 = 6.25;
  const z0 = 20;
  const z1 = 56;
  // marco y cielo
  c.planoX(FRIO.claro, 0, y0 - 0.2, y1 + 0.2, z0 - 3, z1 + 3).planoX(FRIO.cielo, 0, y0, y1, z0, z1);
  // edificios de la ciudad
  const edificios: [number, number, number, string][] = [
    [1.25, 2.25, 40, FRIO.edificioB],
    [2.25, 3.2, 49, FRIO.edificioA],
    [3.2, 4.4, 35, FRIO.edificioB],
    [4.4, 5.3, 44, FRIO.edificioA],
    [5.3, 6.25, 38, FRIO.edificioB],
  ];
  for (const [a, b, alto, color] of edificios) c.planoX(color, 0, a, b, z0, alto);
  // ventanitas encendidas
  const luces: [number, number][] = [
    [1.55, 36], [1.9, 33], [2.5, 45], [2.5, 38], [2.9, 41], [2.7, 31],
    [3.5, 31], [3.8, 26], [4.7, 40], [5.0, 36], [5.6, 34], [5.9, 28],
  ];
  for (const [y, z] of luces) {
    const [px, py] = proy(o, 0, y, z);
    c.rect(FRIO.ventana, px, py, 2, 2);
  }
  // tres ventanitas aparte, para que titilen en la animación (no tocan nada que se pinte encima)
  const titilan = (y: number, z: number, clase: string | undefined): ReactNode => {
    const t = new Capa(o);
    const [px, py] = proy(o, 0, y, z);
    return <g className={clase}>{t.rect(FRIO.ventana, px, py, 2, 2).render()}</g>;
  };
  // luna y estrellas
  const [lx, ly] = proy(o, 0, 5.6, 52);
  c.rect(FRIO.luna, lx, ly, 4, 4).rect(FRIO.cielo, lx + 2, ly, 2, 2);
  for (const [y, z] of [[2.0, 53], [3.4, 55], [4.4, 51], [1.6, 49]] as const) {
    const [sx, sy] = proy(o, 0, y, z);
    c.rect(FRIO.lavanda, sx, sy, 1, 1);
  }
  // travesaño, repisa y reflejo de luz en el piso
  c.planoX(FRIO.claro, 0, y0 - 0.2, y1 + 0.2, 36.5, 38.5).planoX(FRIO.claro, 0, 3.6, 3.9, z0, z1);
  c.caja(0, y0 - 0.4, z0 - 5, 0.6, y1 - y0 + 0.8, 2, FRIO.borde);
  return (
    <>
      {c.render()}
      {titilan(1.55, 29, styles.titilaA)}
      {titilan(4.7, 33, styles.titilaB)}
      {titilan(5.6, 24, styles.titilaC)}
    </>
  );
}

function Cama(): ReactNode {
  const c = new Capa(o);
  c.caja(0.2, 4.9, 0, 2.5, 3, 5, tono(FRIO.borde, -0.35)); // base
  c.caja(0.2, 4.9, 5, 2.5, 3, 4, MARCA.violeta); // colchón con cobija
  c.caja(0.4, 5.0, 9, 2.1, 1, 1.5, FRIO.lavanda); // almohada
  c.caja(0.2, 4.6, 0, 2.5, 0.3, 12, tono(FRIO.borde, -0.2)); // cabecera
  return c.render();
}

function Escritorio(): ReactNode {
  const c = new Capa(o);
  // patas y tablero
  c.caja(1.6, 0, 0, 0.5, 2, 15, tono(FRIO.borde, -0.1)).caja(5.1, 0, 0, 0.5, 2, 15, tono(FRIO.borde, -0.1));
  c.caja(1.4, 0, 15, 4.4, 2.2, 2, FRIO.borde);
  // monitor con la pantalla hacia nosotros
  c.caja(3.1, 0.5, 17, 1, 0.8, 1.5, "#0c0a1f").caja(3.4, 0.7, 18.5, 0.4, 0.4, 3, "#0c0a1f");
  c.caja(2.3, 0.3, 21.5, 2.6, 0.45, 12, "#0c0a1f");
  c.planoY(FRIO.sudadera, 0.75, 2.45, 4.75, 23, 33);
  for (const [z, a, b] of [[31, 2.6, 4.1], [29, 2.6, 3.6], [27, 2.9, 4.5], [25, 2.6, 3.2]] as const) {
    c.planoY(FRIO.lavanda, 0.75, a, b, z, z + 1);
  }
  // teclado y lámpara
  c.caja(3.0, 1.2, 17, 1.6, 0.6, 0.8, tono(FRIO.borde, 0.1));
  c.caja(1.7, 0.6, 17, 0.5, 0.5, 1, FRIO.pelo).caja(1.85, 0.75, 18, 0.2, 0.2, 7, FRIO.pelo);
  c.caja(1.7, 0.45, 24, 0.7, 0.7, 3, FRIO.ventana);
  return c.render();
}

function Cartel(): ReactNode {
  // mapa pequeño en la pared derecha: "otro país" sin banderas
  const c = new Capa(o);
  c.planoY(FRIO.claro, 0, 5.9, 7.7, 38, 54).planoY(FRIO.cielo, 0, 6, 7.6, 39, 53);
  c.planoY(FRIO.edificioB, 0, 6.2, 7.0, 43, 51).planoY(FRIO.edificioB, 0, 6.8, 7.4, 40, 46);
  const [mx, my] = proy(o, 6.9, 0, 47);
  c.rect(FRIO.ventana, mx, my, 2, 2);
  return c.render();
}

function Planta(): ReactNode {
  const c = new Capa(o);
  c.caja(0.4, 0.4, 0, 0.9, 0.9, 6, "#7a4a2a");
  const [x, y] = proy(o, 0.85, 0.85, 6);
  c.rect("#2f8a5c", x - 6, y - 8, 12, 8).rect("#3fb078", x - 3, y - 14, 6, 8).rect("#2f8a5c", x - 8, y - 4, 4, 4);
  return c.render();
}

/** Donde pisa la persona de afuera, en coordenadas del dibujo. */
export const PIES_PERSONA = proy(o, 7, 2.2, 0);

export function CuartoAfuera(): ReactNode {
  const [px, py] = PIES_PERSONA;
  return (
    <g id="cuarto-afuera">
      <Estructura />
      <Piso />
      <Ventana />
      <Cartel />
      <Cama />
      <Planta />
      <Escritorio />
      <SillaAfuera x={px} y={py} />
      <PersonaAfuera x={px} y={py} />
    </g>
  );
}
