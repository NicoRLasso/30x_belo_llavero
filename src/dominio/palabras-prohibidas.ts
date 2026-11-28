export const PALABRAS_PROHIBIDAS: readonly string[] = [
  "garantiza",
  "rendimiento",
  "autorizad",
  "superfinanciera",
  "agente",
  "sin verificacion",
  "sin kyc",
];

// Apoyo para textos propios; no es una defensa contra un atacante.
function normalizar(texto: string): string {
  return texto
    .normalize("NFKC")
    .replace(/\p{Cf}/gu, "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Devuelve las palabras prohibidas presentes (sin tildes, sin mayúsculas). */
export function buscarPalabrasProhibidas(texto: string): string[] {
  const t = normalizar(texto);
  return PALABRAS_PROHIBIDAS.filter((p) => t.includes(p));
}
