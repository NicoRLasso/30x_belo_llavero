function conPuntos(n: number): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** 35000 -> "$35.000" (es-CO, sin decimales). */
export function formatoCop(n: number): string {
  const r = Math.round(Math.abs(n));
  return `${n < 0 && r !== 0 ? "-" : ""}$${conPuntos(r)}`;
}

/** Micro-USDC (1 USDC = 1.000.000) -> "9,74 USDC"; redondeo hacia arriba a 2 decimales. */
export function formatoUsdc(micro: number): string {
  const centavos = Math.ceil(micro / 10_000);
  const enteros = Math.trunc(centavos / 100);
  const dec = String(centavos % 100).padStart(2, "0");
  return `${conPuntos(enteros)},${dec} USDC`;
}

/** Solo "35000" o "35.000"; cualquier otra cosa devuelve null. */
export function leerMontoCop(texto: string): number | null {
  if (!/^\d+$/.test(texto) && !/^\d{1,3}(\.\d{3})+$/.test(texto)) return null;
  const n = Number(texto.replaceAll(".", ""));
  return Number.isSafeInteger(n) ? n : null;
}
