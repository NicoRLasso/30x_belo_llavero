export const PALABRAS_PROHIBIDAS: readonly string[] = [
  "garantiza",
  "rendimiento",
  "autorizad",
  "superfinanciera",
  "agente",
  "sin verificacion",
  "sin kyc",
];

function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

/** Devuelve las palabras prohibidas presentes (sin tildes, sin mayúsculas). */
export function buscarPalabrasProhibidas(texto: string): string[] {
  const t = normalizar(texto);
  return PALABRAS_PROHIBIDAS.filter((p) => t.includes(p));
}
