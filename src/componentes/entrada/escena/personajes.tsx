import type { ReactNode } from "react";
import { Pixeles, type Pix } from "./iso";
import { CALIDO, FRIO, MARCA, tono } from "./paleta";
import { estilos as styles } from "./estilos";

/**
 * Personajes de pixel art, dibujados con rectángulos relativos a los pies (0, 0).
 * Proporciones propias: cuerpo de 42 a 44 px y cabeza de 9 px (un quinto de la altura).
 * Cada personaje lleva `data-personaje` y su cabeza va en un grupo `data-parte="cabeza"`.
 */

type Props = { x: number; y: number };

function Sombra({ color }: { color: string }): ReactNode {
  return <Pixeles r={[[color, -8, -1, 16, 3]]} />;
}

/* ---------- Persona de afuera: sentada, de noche, con su celular ---------- */

// brillo de la pantalla (dos anillos de luz)
const HALO_CELULAR: readonly Pix[] = [
  [FRIO.borde, 1, -34, 12, 15],
  [FRIO.claro, 2, -33, 10, 13],
];
// cuerpo del celular y pantalla encendida
const CUERPO_CELULAR: readonly Pix[] = [
  ["#0c0a1f", 3, -32, 7, 11],
  [FRIO.lavanda, 4, -31, 5, 9],
  [MARCA.violeta, 4, -31, 5, 2],
  [FRIO.claro, 5, -28, 3, 1],
  [FRIO.claro, 5, -26, 3, 1],
];
// pantalla apagada: tapa la pantalla mientras la persona aún no toca el celular (solo en la animación)
const PANTALLA_APAGADA: readonly Pix[] = [["#0c0a1f", 4, -31, 5, 9]];

export function SillaAfuera({ x, y }: Props): ReactNode {
  return (
    <g transform={`translate(${x} ${y})`}>
      <Pixeles
        r={[
          [tono(FRIO.borde, -0.3), -9, -37, 18, 20],
          [FRIO.borde, -8, -36, 16, 18],
          [FRIO.borde, -10, -15, 20, 3],
          [tono(FRIO.borde, -0.4), -10, -12, 20, 1],
          [FRIO.pelo, -1, -11, 2, 8],
          [FRIO.pelo, -8, -3, 16, 2],
          [FRIO.pelo, -9, -2, 3, 2],
          [FRIO.pelo, 6, -2, 3, 2],
        ]}
      />
    </g>
  );
}

export function PersonaAfuera({ x, y }: Props): ReactNode {
  const jean = "#1c1740";
  return (
    <g id="persona-afuera" data-personaje="afuera" transform={`translate(${x} ${y})`}>
      <Pixeles
        r={[
          // piernas: rodillas hacia nosotros, pantorrillas y zapatillas
          [jean, -6, -18, 5, 5],
          [jean, 1, -18, 5, 5],
          [jean, -6, -13, 4, 11],
          [jean, 2, -13, 4, 11],
          [FRIO.lavanda, -7, -2, 5, 2],
          [FRIO.lavanda, 2, -2, 5, 2],
          // torso con sudadera
          [FRIO.sudadera, -7, -32, 14, 14],
          [MARCA.violeta, 5, -32, 2, 14],
          [MARCA.violeta, -3, -32, 6, 2],
          // brazo que descansa
          [FRIO.sudadera, -10, -31, 3, 12],
          [MARCA.violeta, -10, -22, 1, 3],
          [FRIO.piel, -10, -19, 3, 3],
          // cuello
          [FRIO.pielSombra, -1, -33, 2, 1],
        ]}
      />
      <g data-parte="cabeza">
        <Pixeles
          r={[
            [FRIO.piel, -4, -39, 8, 6],
            [FRIO.pielSombra, 3, -39, 1, 6],
            [FRIO.pelo, -5, -42, 10, 3],
            [FRIO.pelo, -5, -39, 1, 3],
            [FRIO.pelo, 4, -39, 1, 3],
            [FRIO.pelo, -2, -36, 1, 1],
            [FRIO.pelo, 1, -36, 1, 1],
            [FRIO.lavanda, -5, -38, 1, 4],
          ]}
        />
      </g>
      <g id="celular-afuera" className={styles.toque}>
        <g className={styles.halo}>
          <Pixeles r={HALO_CELULAR} />
        </g>
        <Pixeles r={CUERPO_CELULAR} />
        <g className={styles.pantallaApagada}>
          <Pixeles r={PANTALLA_APAGADA} />
        </g>
        <Pixeles
          r={[
            // mano y antebrazo que sostienen el celular
            [FRIO.sudadera, 9, -31, 3, 7],
            [FRIO.piel, 3, -22, 6, 3],
            [FRIO.piel, 9, -24, 3, 3],
          ]}
        />
      </g>
    </g>
  );
}

/* ---------- Señora mayor en la tienda: canas, cardigan, celular en la mano ---------- */

export function Senora({ x, y, sombra }: Props & { sombra: string }): ReactNode {
  const rosa = "#c4566e";
  return (
    <g id="senora" data-personaje="senora" transform={`translate(${x} ${y})`}>
      <Sombra color={sombra} />
      <Pixeles
        r={[
          // piernas, medias y zapatos
          [CALIDO.pielSombra, -4, -9, 3, 7],
          [CALIDO.pielSombra, 1, -9, 3, 7],
          [CALIDO.tinta, -5, -2, 4, 2],
          [CALIDO.tinta, 1, -2, 4, 2],
          // falda
          ["#5b4636", -6, -17, 12, 9],
          ["#44342a", 4, -17, 2, 9],
          // cardigan, blusa y sombra del costado
          [rosa, -6, -32, 12, 15],
          [CALIDO.crema, -2, -32, 4, 11],
          ["#9a3f56", 4, -32, 2, 15],
          // brazo derecho caído
          [rosa, 6, -31, 3, 12],
          [CALIDO.piel, 6, -19, 3, 3],
          [CALIDO.pielSombra, -1, -33, 2, 1],
        ]}
      />
      <g data-parte="cabeza">
        <Pixeles
          r={[
            [CALIDO.piel, -4, -39, 8, 6],
            [CALIDO.pielSombra, 3, -39, 1, 6],
            [CALIDO.cana, -5, -42, 10, 3],
            [CALIDO.cana, -5, -39, 2, 5],
            [CALIDO.canaSombra, 3, -39, 2, 5],
            [CALIDO.cana, -2, -43, 4, 1],
            [CALIDO.tinta, -2, -37, 1, 1],
            [CALIDO.tinta, 1, -37, 1, 1],
            ["#b0504a", -1, -35, 2, 1],
          ]}
        />
      </g>
      <g id="celular-tienda">
        <Pixeles
          r={[
            // antebrazo y mano que sostienen el celular
            [rosa, -9, -31, 3, 9],
            [CALIDO.piel, -9, -22, 6, 3],
            // celular: cuerpo y pantalla encendida
            ["#0c0a1f", -10, -31, 7, 10],
            [FRIO.claro, -9, -30, 5, 8],
            [FRIO.lavanda, -8, -29, 3, 2],
            [FRIO.lavanda, -8, -26, 3, 1],
          ]}
        />
      </g>
    </g>
  );
}

/* ---------- Tendero detrás del mostrador ---------- */

export function Tendero({ x, y, sombra }: Props & { sombra: string }): ReactNode {
  const camisa = "#d9a21b";
  const delantal = "#f3eee4";
  return (
    <g id="tendero" data-personaje="tendero" transform={`translate(${x} ${y})`}>
      <Sombra color={sombra} />
      <Pixeles
        r={[
          // piernas y zapatos
          ["#2b2f55", -5, -16, 4, 14],
          ["#2b2f55", 1, -16, 4, 14],
          [CALIDO.tinta, -6, -2, 5, 2],
          [CALIDO.tinta, 1, -2, 5, 2],
          // camisa, delantal y bolsillo
          [camisa, -7, -34, 14, 18],
          ["#a77a10", 5, -34, 2, 18],
          [delantal, -5, -30, 10, 14],
          [CALIDO.rojo, -5, -30, 10, 2],
          ["#d8d2c4", -3, -24, 4, 3],
          // brazo izquierdo caído
          [camisa, -10, -33, 3, 13],
          [CALIDO.pielTendero, -10, -20, 3, 3],
          [tono(CALIDO.pielTendero, -0.2), -1, -35, 2, 1],
        ]}
      />
      <g id="tendero-brazo" className={styles.brazo}>
        <Pixeles
          r={[
            // brazo derecho apoyado sobre el mostrador
            [camisa, 7, -33, 3, 10],
            [CALIDO.pielTendero, 7, -23, 3, 3],
          ]}
        />
      </g>
      <g data-parte="cabeza">
        <Pixeles
          r={[
            [CALIDO.pielTendero, -4, -41, 8, 7],
            [tono(CALIDO.pielTendero, -0.2), 3, -41, 1, 7],
            [CALIDO.tinta, -5, -44, 10, 3],
            [CALIDO.tinta, -5, -41, 1, 3],
            [CALIDO.tinta, 4, -41, 1, 3],
            [CALIDO.tinta, -2, -39, 1, 1],
            [CALIDO.tinta, 1, -39, 1, 1],
            [CALIDO.tinta, -2, -36, 4, 1],
            [CALIDO.rojo, -4, -44, 8, 1],
          ]}
        />
      </g>
    </g>
  );
}
