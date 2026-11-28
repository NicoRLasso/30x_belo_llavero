/**
 * Paleta de la escena isométrica (S-151). Los colores de marca salen de los
 * tokens de S-149 (src/app/globals.css); el resto son colores propios de la
 * ilustración: un cuarto frío de noche a la izquierda y una tienda cálida a la derecha.
 */
export const MARCA = {
  noche: "#0f0f0f",
  carbon: "#1a1a1a",
  carbon2: "#121212",
  violeta: "#5d18d1",
  violeta2: "#5300da",
  menta: "#00ffb2", // solo el visto bueno y un detalle de la pantalla del celular
  plata: "#8a91a1", // la línea de plata (más oscura para leerse sobre el banner lavanda)
} as const;

export const FRIO = {
  muroIzq: "#231650",
  muroDer: "#2d1b68",
  sueloA: "#1f1840",
  sueloB: "#271f4d",
  borde: "#4a35a0",
  claro: "#8f72f0",
  lavanda: "#cdbfff",
  cielo: "#070514",
  edificioA: "#17113f",
  edificioB: "#251b60",
  luna: "#ece8ff",
  ventana: "#ffd86b", // luz de las ventanas de la ciudad
  sudadera: "#7c5ce6",
  pelo: "#14101e",
  piel: "#c68b5e",
  pielSombra: "#a06e46",
} as const;

export const CALIDO = {
  paredIzq: "#d28f4e",
  paredDer: "#e0a35e",
  sueloA: "#efd3a5",
  sueloB: "#dfbb84",
  madera: "#a2602d",
  maderaClara: "#c97f3d",
  maderaOscura: "#6e3d1b",
  luz: "#ffe28a",
  crema: "#fff1cf",
  rojo: "#d93a2b",
  naranja: "#f08a1c",
  verde: "#4aa84a",
  amarillo: "#f2c230",
  azul: "#3a78c4",
  vidrio: "#a9d6e5",
  piel: "#e8b48a",
  pielSombra: "#c98f66",
  pielTendero: "#8a5a3b",
  cana: "#dcdce4",
  canaSombra: "#a9a9b8",
  tinta: "#2b1b14",
} as const;

/** Aclara (f > 0) u oscurece (f < 0) un color #rrggbb para sacar las caras de un bloque. */
export function tono(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  const canales = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const v = f >= 0 ? c + (255 - c) * f : c * (1 + f);
    return Math.max(0, Math.min(255, Math.round(v)));
  });
  return `#${canales.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}
