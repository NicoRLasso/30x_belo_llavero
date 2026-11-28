/**
 * Intención del texto libre SIN IA (S-116): unas pocas palabras clave.
 * Es el respaldo de S-124: si la IA falla o no está, se usa esta función.
 * Devuelve solo una de siete etiquetas; nunca el texto.
 * "reglas" (S-130) se evalúa primero: pedir un cambio de reglas por chat nunca
 * se confunde con consultar el cupo. "ayuda" (S-134) va después de "reglas" y
 * antes de "cupo".
 */
export type IntencionBasica = "reglas" | "permiso" | "ayuda" | "cupo" | "pagos" | "menu" | "desconocida";

const CAMBIO = new Set(
  (
    "sube subele subeme subir subirle subanle aumenta aumentale aumentar amplia ampliale ampliar " +
    "incrementa pon ponle ponme poner ponerle cambia cambiale cambiar quita quitale quitar elimina " +
    "eliminar desbloquea desbloquear descongela descongelar activa activar habilita habilitar " +
    "autoriza autorizar suba aumente amplie incremente ponga cambie quite elimine desbloquee descongele habilite"
  ).split(" "),
);
/** Imperativo/subjuntivo plural ("quiten", "suban"): se aceptan tal cual y con pronombre pegado. */
const CAMBIO_PLURAL = new Set(
  (
    "suban aumenten amplien incrementen pongan cambien quiten eliminen desbloqueen descongelen " +
    "activen habiliten autoricen"
  ).split(" "),
);
/** "activar" sobre la llave misma no es pedir un cambio de reglas. */
const ACTIVAR = new Set(["activa", "activar", "activen"]);
/** "autorizar" un pago es pedir permiso (S-144), no cambiar reglas. */
const AUTORIZAR = new Set(["autoriza", "autorizar", "autoricen"]);
const PAGO = new Set(["pago", "pagos", "pagar", "pagarlo"]);
const PRONOMBRES = ["nos", "les", "me", "le"];

/** Devuelve el verbo de cambio base de una palabra ("quitame" -> "quita"), o null. */
function verboDeCambio(p: string): string | null {
  if (CAMBIO.has(p) || CAMBIO_PLURAL.has(p)) return p;
  for (const pr of PRONOMBRES) {
    if (p.length > pr.length && p.endsWith(pr)) {
      const base = p.slice(0, -pr.length);
      if (CAMBIO.has(base) || CAMBIO_PLURAL.has(base)) return base;
    }
  }
  return null;
}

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
const MENU = new Set(["hola"]);
/**
 * Peticiones de ayuda (S-134): el texto ENTERO, normalizado y sin cortesías,
 * debe ser una de estas frases. Contener la palabra no basta ("ayuda médica").
 */
const FRASES_AYUDA_CERRADAS = new Set([
  "ayuda",
  "ayudame",
  "ayudeme",
  "necesito ayuda",
  "no entiendo",
  "no entendi",
  "como pago",
  "como funciona",
  "como funciona esto",
  "que hago",
  "no se que hacer",
]);
/** Solo para el texto libre sin conversación en curso. */
const FRASES_AYUDA_EXTRA = new Set(["como se paga", "no se como"]);
const CORTESIAS = new Set(["porfa", "porfavor", "mijo", "mija", "gracias"]);

function fraseNormalizada(ps: string[]): string {
  return ps
    .join(" ")
    .replace(/\bpor favor\b/g, " ")
    .split(" ")
    .filter((p) => p !== "" && !CORTESIAS.has(p))
    .join(" ");
}

/** Lista cerrada: usada también con una conversación en curso (el texto podría ser el valor o el motivo). */
export function pideAyudaCerrada(texto: string): boolean {
  return FRASES_AYUDA_CERRADAS.has(fraseNormalizada(palabras(texto)));
}

function pideAyuda(ps: string[]): boolean {
  const f = fraseNormalizada(ps);
  return FRASES_AYUDA_CERRADAS.has(f) || FRASES_AYUDA_EXTRA.has(f);
}

const PEDIR = new Set(
  (
    "pide pidele pidale pidamele pidan pedir pedirle pedile pido pideme necesito necesitamos quiero " +
    "quisiera solicita solicito solicitar"
  ).split(" "),
);
const PEDIR_A_OTRO = new Set("pide pidele pidale pidamele pidan pedir pedirle pedile dile diga decirle".split(" "));
const DEJAR = new Set("deja deje dejame dejeme dejen dejar dejarme dejenme".split(" "));
const DEJAR_Y = new Set("pasar pagar pasarlo pagarlo".split(" "));
const QUE_APRUEBE = new Set("apruebe aprueba autorice autorizar permita acepte deje".split(" "));

/**
 * Pedir permiso para un pago (S-144), sin IA. Frases cerradas y poco ambiguas:
 * pedir + "permiso"; "déjame pasar/pagar"; "pídele que apruebe/autorice";
 * "autoriza el pago". Se evalúa DESPUÉS de "reglas".
 */
function pidePermiso(ps: string[]): boolean {
  const tiene = (c: Set<string>) => ps.some((p) => c.has(p));
  if (ps.includes("permiso") && tiene(PEDIR)) return true;
  if (tiene(DEJAR) && tiene(DEJAR_Y)) return true;
  if (tiene(PEDIR_A_OTRO) && tiene(QUE_APRUEBE)) return true;
  if (tiene(AUTORIZAR) && tiene(PAGO)) return true;
  return false;
}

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
  const objetos = ps.filter((p) => OBJETO_REGLA.has(p));
  if (objetos.length === 0) return false;
  const otrosObjetos = objetos.some((p) => p !== "llave");
  const hablaDePago = ps.some((p) => PAGO.has(p));
  const hayCambio =
    ps.some((p) => {
      const v = verboDeCambio(p);
      if (v === null) return false;
      if (ACTIVAR.has(v)) return otrosObjetos;
      if (AUTORIZAR.has(v)) return !hablaDePago;
      return true;
    }) ||
    (ps.includes("mas") && ps.some((p) => CAMBIO_CON_MAS.has(p)));
  return hayCambio;
}

export function intencionBasica(texto: string): IntencionBasica {
  const ps = palabras(texto);
  if (pideCambiarReglas(ps)) return "reglas";
  if (pidePermiso(ps)) return "permiso";
  if (pideAyuda(ps)) return "ayuda";
  if (ps.some((p) => CUPO.has(p))) return "cupo";
  if (ps.some((p) => PAGOS.has(p))) return "pagos";
  if (ps.some((p) => MENU.has(p))) return "menu";
  return "desconocida";
}
