/** Contraste WCAG 2.x y lectura de tokens de color en hex desde globals.css. */

export type Rgb = readonly [number, number, number];

export function hexARgb(hex: string): Rgb {
  const limpio = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(limpio)) {
    throw new Error(`Color hex invalido: ${hex}`);
  }
  return [
    parseInt(limpio.slice(0, 2), 16),
    parseInt(limpio.slice(2, 4), 16),
    parseInt(limpio.slice(4, 6), 16),
  ];
}

function canal(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function luminancia(hex: string): number {
  const [r, g, b] = hexARgb(hex);
  return 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b);
}

export function razonContraste(a: string, b: string): number {
  const la = luminancia(a);
  const lb = luminancia(b);
  const [claro, oscuro] = la >= lb ? [la, lb] : [lb, la];
  return (claro + 0.05) / (oscuro + 0.05);
}

/** Lee los `--color-*: #hex;` del CSS. Devuelve nombre sin prefijo -> hex en minusculas. */
export function leerTokensDeColor(css: string): Map<string, string> {
  const tokens = new Map<string, string>();
  for (const m of css.matchAll(/--color-([a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    const [, nombre, hex] = m;
    if (nombre && hex) tokens.set(nombre, hex.toLowerCase());
  }
  return tokens;
}
