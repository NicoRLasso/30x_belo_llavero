import type { ReactNode } from "react";
import { tono } from "./paleta";

/** Proyección isométrica 2:1: una casilla mide 16 px de ancho por 8 de alto. */
export const U = 8;

export type Origen = { readonly ox: number; readonly oy: number };
export type Punto = readonly [number, number];

/** Casilla (x, y) y altura z a coordenadas del dibujo. Siempre enteros. */
export function proy(o: Origen, x: number, y: number, z: number): Punto {
  return [Math.round(o.ox + (x - y) * U), Math.round(o.oy + ((x + y) * U) / 2 - z)];
}

function trazo(puntos: readonly Punto[]): string {
  return `${puntos.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x} ${y}`).join("")}Z`;
}

export type Tonos = { readonly top: string; readonly izq: string; readonly der: string };

/** Caras de un bloque a partir de un color base. */
export function tonos(base: string): Tonos {
  return { top: tono(base, 0.2), izq: base, der: tono(base, -0.28) };
}

type Pieza = { fill: string; d: string };

function emitir(piezas: readonly Pieza[], agrupar: boolean): ReactNode {
  const salida: Pieza[] = [];
  if (agrupar) {
    const por = new Map<string, string>();
    for (const p of piezas) por.set(p.fill, (por.get(p.fill) ?? "") + p.d);
    for (const [fill, d] of por) salida.push({ fill, d });
  } else {
    for (const p of piezas) {
      const ultima = salida[salida.length - 1];
      if (ultima && ultima.fill === p.fill) ultima.d += p.d;
      else salida.push({ ...p });
    }
  }
  return salida.map((p, i) => <path key={i} fill={p.fill} d={p.d} />);
}

/**
 * Acumula formas en orden de pintado y las emite como pocos <path>:
 * junta las consecutivas del mismo color (o todas, si `agrupar`, cuando no se solapan).
 */
export class Capa {
  private piezas: Pieza[] = [];

  constructor(private readonly o: Origen) {}

  /** Polígono con puntos ya en coordenadas del dibujo. */
  poli(fill: string, puntos: readonly Punto[]): this {
    this.piezas.push({ fill, d: trazo(puntos) });
    return this;
  }

  /** Rectángulo en coordenadas del dibujo. */
  rect(fill: string, x: number, y: number, w: number, h: number): this {
    this.piezas.push({ fill, d: `M${x} ${y}h${w}v${h}h${-w}Z` });
    return this;
  }

  /** Suelo (z fijo) entre las casillas indicadas. */
  suelo(fill: string, xa: number, xb: number, ya: number, yb: number, z = 0): this {
    const o = this.o;
    return this.poli(fill, [proy(o, xa, ya, z), proy(o, xb, ya, z), proy(o, xb, yb, z), proy(o, xa, yb, z)]);
  }

  /** Cara sobre el plano x = x0 (pared izquierda y caras que miran a la derecha). */
  planoX(fill: string, x0: number, ya: number, yb: number, za: number, zb: number): this {
    const o = this.o;
    return this.poli(fill, [proy(o, x0, ya, za), proy(o, x0, yb, za), proy(o, x0, yb, zb), proy(o, x0, ya, zb)]);
  }

  /** Cara sobre el plano y = y0 (pared derecha y caras que miran a la izquierda). */
  planoY(fill: string, y0: number, xa: number, xb: number, za: number, zb: number): this {
    const o = this.o;
    return this.poli(fill, [proy(o, xa, y0, za), proy(o, xb, y0, za), proy(o, xb, y0, zb), proy(o, xa, y0, zb)]);
  }

  /** Bloque: x, y, z es la esquina de atrás; w, d, h son ancho, fondo y alto. */
  caja(x: number, y: number, z: number, w: number, d: number, h: number, c: Tonos | string): this {
    const t = typeof c === "string" ? tonos(c) : c;
    return this.suelo(t.top, x, x + w, y, y + d, z + h)
      .planoY(t.izq, y + d, x, x + w, z, z + h)
      .planoX(t.der, x + w, y, y + d, z, z + h);
  }

  /** Punto en coordenadas del dibujo para colocar detalles sueltos. */
  pt(x: number, y: number, z: number): Punto {
    return proy(this.o, x, y, z);
  }

  render(agrupar = false): ReactNode {
    return emitir(this.piezas, agrupar);
  }
}

/** Rectángulos de pixel art relativos a un punto: [color, x, y, ancho, alto]. */
export type Pix = readonly [string, number, number, number, number];

/** Dibuja una lista de rectángulos, juntando los consecutivos del mismo color. */
export function Pixeles({ r }: { r: readonly Pix[] }): ReactNode {
  return emitir(
    r.map(([fill, x, y, w, h]) => ({ fill, d: `M${x} ${y}h${w}v${h}h${-w}Z` })),
    false,
  );
}
