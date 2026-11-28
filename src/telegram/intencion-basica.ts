/**
 * Intención del texto libre SIN IA (S-116): unas pocas palabras clave.
 * Es el respaldo de S-124: si la IA falla o no está, se usa esta función.
 * Devuelve solo una de cinco etiquetas; nunca el texto.
 * "reglas" (S-130) se evalúa primero: pedir un cambio de reglas por chat nunca
 * se confunde con consultar el cupo.
 */
export type IntencionBasica = "reglas" | "cupo" | "pagos" | "menu" | "desconocida";

const CAMBIO = new Set(
  (
    "sube subele subeme subir subirle subanle aumenta aumentale aumentar amplia ampliale ampliar " +
    "incrementa pon ponle ponme poner ponerle cambia cambiale cambiar quita quitale quitar elimina " +
    "eliminar desbloquea desbloquear descongela descongelar activa activar habilita habilitar " +
    "autoriza autorizar"
  ).split(" "),
);
/** Cuentan como cambio solo si el texto también trae "mas". */
const CAMBIO_CON_MAS = new Set(["dame", "dale", "regala", "regalame"]);
const OBJETO_REGLA = new Set(
  (
    "cupo tope limite limites regla reglas categoria categorias saldo plata maximo llave " +
    "mercado mercados salud servicio servicios transporte restaurante restaurantes licor licores apuesta apuestas"
  ).split(" "),
);
const SIN_LIMITE = new Set(["ilimitado", "ilimitada", "ilimitados"]);
const SIN_SIGUIENTE = new Set(["limite", "tope", "restriccion", "restricciones"]);

const CUPO = new Set(["cuanto", "queda", "cupo", "saldo", "tope"]);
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

function pideCambiarReglas(ps: string[]): boolean {
  if (ps.some((p) => SIN_LIMITE.has(p))) return true;
  if (ps.some((p, i) => p === "sin" && SIN_SIGUIENTE.has(ps[i + 1] ?? ""))) return true;
  const hayCambio = ps.some((p) => CAMBIO.has(p)) || (ps.includes("mas") && ps.some((p) => CAMBIO_CON_MAS.has(p)));
  return hayCambio && ps.some((p) => OBJETO_REGLA.has(p));
}

export function intencionBasica(texto: string): IntencionBasica {
  const ps = palabras(texto);
  if (pideCambiarReglas(ps)) return "reglas";
  if (ps.some((p) => CUPO.has(p))) return "cupo";
  if (ps.some((p) => PAGOS.has(p))) return "pagos";
  if (ps.some((p) => MENU.has(p))) return "menu";
  return "desconocida";
}
