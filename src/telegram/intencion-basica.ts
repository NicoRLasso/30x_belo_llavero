/**
 * Intención del texto libre SIN IA (S-116): unas pocas palabras clave.
 * Es el respaldo de S-124: si la IA falla o no está, se usa esta función.
 * Devuelve solo una de cuatro etiquetas; nunca el texto.
 */
export type IntencionBasica = "cupo" | "pagos" | "menu" | "desconocida";

const CUPO = new Set(["cuanto", "queda", "cupo", "saldo"]);
const PAGOS = new Set(["pagos", "movimientos"]);
const MENU = new Set(["ayuda", "hola"]);

/** Solo se miran los primeros caracteres: un texto largo no cuesta más. */
const MAX_CARACTERES = 500;

function palabras(texto: string): string[] {
  return texto
    .slice(0, MAX_CARACTERES)
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .split(/[^a-z0-9]+/)
    .filter((p) => p !== "");
}

export function intencionBasica(texto: string): IntencionBasica {
  const ps = palabras(texto);
  if (ps.some((p) => CUPO.has(p))) return "cupo";
  if (ps.some((p) => PAGOS.has(p))) return "pagos";
  if (ps.some((p) => MENU.has(p))) return "menu";
  return "desconocida";
}
