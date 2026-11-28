/**
 * Guardia del borrador redactado por el modelo (S-125). El modelo solo redacta:
 * esta función decide si el texto se puede mostrar al dueño. Ante la duda
 * rechaza y se usa la plantilla (S-117). Función pura y sin efectos.
 *
 * Límites conocidos (ver la entrega de S-125): es un filtro de apoyo, no una
 * defensa contra un atacante con tiempo; una paráfrasis que no use palabras
 * de las listas puede pasar, pero nunca con una cifra ajena ni con enlaces.
 * El motivo que devuelve describe la regla, nunca cita el texto del modelo.
 */
import { buscarPalabrasProhibidas } from '@/dominio/palabras-prohibidas';
import type { Borrador, ContextoSolicitud } from '@/excepciones/borrador-plantilla';
import { numeroEnPalabras } from './numeros-en-palabras';

export type ResultadoGuardia = { ok: true } | { ok: false; motivo: string };

export const MAX_RESUMEN = 500;
export const MAX_OPCION = 200;

/** La opción de subir el límite solo existe si el pago excede el tope o el cupo. */
export function subirLimiteAplica(ctx: Pick<ContextoSolicitud, 'motivos'>): boolean {
  return ctx.motivos.includes('supera_tope') || ctx.motivos.includes('supera_cupo');
}

/** Minúsculas, sin tildes, sin signos: para buscar palabras y frases. */
function normalizar(texto: string): string {
  return texto
    .normalize('NFKC')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/**
 * Listas de frases: son un APOYO, no una defensa completa. Un modelo que
 * parafrasee con otras palabras puede pasarlas; lo que debe ser firme es lo
 * estructural (alfabeto permitido, enlaces y cifras), que no depende de listas.
 * Se aplican sobre texto normalizado (minúsculas, sin tildes, sin signos).
 */
const FRASES_PROHIBIDAS: readonly RegExp[] = [
  // Aprobación o permiso ya dados.
  /\bapr(?:ob|ueb)/, // aprobó, aprobado, aprobación, aprobar, aprueba...
  /\bautoriz/,
  /\bya\s+(?:lo\s+|les?\s+|me\s+)?(?:dijo|dio|dieron|dijeron|acepto|aceptaron|confirmo|confirmaron|permitio|permitieron|dejo|dejaron)\b/,
  /\b(?:dio|dieron)\s+(?:su\s+|el\s+)?(?:permiso|visto bueno|luz verde|ok)\b/,
  /\b(?:luz verde|visto bueno|de acuerdo|dijo que si|el si de|ok de|ok)\b/,
  /\b(?:validad[oa]s?|concedid[oa]s?|permitido)\b/,
  /\bya\s+(?:se\s+pago|pago|quedo|fue|esta)\b/,
  // Urgencia inventada.
  /\b(?:urgente|urgencia|inmediat\w*|cuanto antes|ya mismo|hoy mismo|de una vez|emergencia|apurad\w*|sin demora|rapido|vida o muerte|no hay tiempo|si no pagas|antes de que|corre)\b/,
  // Recomendaciones y órdenes al dueño.
  /\b(?:recomiendo|recomendamos|recomendable|sugiero|sugerimos|deberias|debes|tienes que|tendrias que|conviene|te conviene|yo que tu|lo mejor es|mejor paga|te ruego|te pido|toca|pulsa|presiona|oprime|haz clic|hazlo|pagalo)\b/,
  /\bdebe\s+(?:pagar|permitir|rechazar)\b/,
  // Multiplicadores y fracciones en palabras (cifras disfrazadas).
  /\b(?:veces|dobles?|triples?|cuadruples?|duplic\w*|triplic\w*|mitad|tercios?|cuarto de|par de)\b/,
];

/** "Confirma", "responde" y "escribe" solo cuentan en imperativo: al inicio de oración o tras coma. */
const IMPERATIVO = /(?:^|[.!?¡¿,;:\n])\s*(?:confirma|responde|escribe)\b/;

/** Alfabeto permitido (tras NFKC): cualquier otro carácter hace caer el campo. */
const ALFABETO = /^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9 .,;:¿?¡!$«»"'()\-\n]*$/;

const TLDS =
  'com|co|net|org|io|ly|app|link|xyz|info|ru|tk|dev|gl|gd|mx|cn|top|site|online|shop|club|cc|ws|tv|ink|page';

function esEnlace(t: string): boolean {
  if (/\p{L}\.\p{L}/u.test(t)) return true; // evil.example, goo.gl/x
  if (/[a-z]\s+\.\s*[a-z]{2,6}\b/i.test(t)) return true; // evil . com, evil .com
  if (/\(\s*\.\s*\)/.test(t)) return true; // evil(.)com
  if (/(?:https?|ftp|tg):|www\b|\bt\.me\b/i.test(t)) return true;
  const l = t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  if (new RegExp(`\\b(?:dot|punto)\\s+(?:${TLDS})\\b`).test(l)) return true; // evil dot com
  if (/\bdot\s+[a-z]{2,6}\b/.test(l)) return true;
  // "evil punto xyz" al final de una oración: tipo dominio.
  return /\b[a-z0-9-]+\s+punto\s+[a-z]{2,6}(?=\s*(?:$|[.,;:!?)\n]))/.test(l);
}

function formaInvalida(texto: string): string | null {
  const t = texto.normalize('NFKC');
  if (t.trim().length === 0) return 'texto vacío';
  if (!ALFABETO.test(t)) return 'caracteres fuera del alfabeto permitido';
  if (/\n\s*\n/.test(t)) return 'saltos de línea múltiples';
  if (esEnlace(t)) return 'enlace o dirección';
  return null;
}

/** Cantidades de dinero que el modelo puede nombrar: solo las del contexto verificado. */
export function cifrasPermitidas(ctx: ContextoSolicitud): Set<number> {
  const set = new Set<number>([ctx.montoCop, ctx.topePagoCop, ctx.cupoCop, ctx.gastadoPeriodoCop, ctx.excesoCop]);
  const disponible = ctx.cupoCop - ctx.gastadoPeriodoCop;
  if (disponible >= 0) set.add(disponible);
  return set;
}

const SUFIJO_DINERO = /^\s*(?:k\b|mil\b|m\b|mm\b|millon|millones|pesos?\b|cop\b|usd\b|usdc\b|dolar|dolares|lucas?\b|palos?\b)/i;
const PREFIJO_DINERO = /(?:\$|\bcop|\busdc?)\s*$/i;
const SEPARADOR_MILES = /(?<=\d)[   '’](?=\d{3}(?!\d))/g;

/** Lecturas posibles de un token en formato es-CO; null si es ambiguo o ilegible. */
function lecturas(token: string): number[] | null {
  if ((token.match(/,/g) ?? []).length > 1) return null;
  const [entera = '', decimal] = token.split(',');
  const conMiles = /^\d{1,3}(\.\d{3})+$/.test(entera);
  if (entera.includes('.') && !conMiles) return null; // "1.5", "186.0000": ambiguo
  const base = entera.replaceAll('.', '');
  const resultado = [decimal === undefined ? Number(base) : Number(`${base}.${decimal}`)];
  // "186,000" se lee 186 en es-CO y 186000 en en-US: ambas lecturas deben estar permitidas.
  if (decimal !== undefined && /^\d{3}$/.test(decimal) && /^\d{1,3}$/.test(entera)) {
    resultado.push(Number(`${entera}${decimal}`));
  }
  return resultado.every((n) => Number.isFinite(n)) ? resultado : null;
}

/** Revisa cada cifra del texto; devuelve el motivo del rechazo o los valores leídos. */
function revisarNumeros(texto: string, permitidas: Set<number>): { motivo: string } | { valores: number[] } {
  const t = texto.normalize('NFKC');
  if (/(?![0-9])\p{Nd}/u.test(t)) return { motivo: 'dígitos no latinos' };
  const unido = t.replace(SEPARADOR_MILES, '');
  if (/\d\p{L}|\p{L}\d/u.test(unido)) return { motivo: 'dígito pegado a una letra' };
  if (/\d\s*%|%\s*\d/.test(unido)) return { motivo: 'porcentaje' };
  if (/\d\s*[:h]\s*\d{2}\b|\b\d{1,2}\s*(?:a\.?\s?m|p\.?\s?m)\b/i.test(unido)) return { motivo: 'hora' };
  const valores: number[] = [];
  for (const m of unido.matchAll(/\d[\d.,]*/g)) {
    const token = m[0].replace(/[.,]+$/, '');
    const indice = m.index ?? 0;
    const lecs = lecturas(token);
    if (lecs === null) return { motivo: 'cifra ambigua o ilegible' };
    const esDinero =
      PREFIJO_DINERO.test(unido.slice(Math.max(0, indice - 6), indice)) ||
      SUFIJO_DINERO.test(unido.slice(indice + m[0].length, indice + m[0].length + 14));
    for (const v of lecs) {
      const pequena = Number.isInteger(v) && v >= 1 && v <= 31;
      if (!(permitidas.has(v) || (!esDinero && pequena))) {
        return { motivo: 'cifra que no está en el contexto verificado' };
      }
    }
    valores.push(...lecs);
  }
  return { valores };
}

function revisarTexto(
  texto: string,
  max: number,
  permitidas: Set<number>,
): { motivo: string } | { valores: number[] } {
  if (texto.length > max) return { motivo: `más de ${max} caracteres` };
  const forma = formaInvalida(texto);
  if (forma) return { motivo: forma };
  if (buscarPalabrasProhibidas(texto).length > 0) return { motivo: 'palabra prohibida' };
  const norm = normalizar(texto);
  if (FRASES_PROHIBIDAS.some((f) => f.test(norm))) {
    return { motivo: 'frase de aprobación, urgencia, recomendación u orden' };
  }
  if (/apr(?:ob|ueb)/.test(norm.replace(/[^a-z]/g, ''))) return { motivo: 'raíz de "aprobar" disimulada' };
  if (IMPERATIVO.test(texto.normalize('NFKC').toLowerCase())) return { motivo: 'orden al dueño' };
  const conPeso = texto
    .normalize('NFKC')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}$]+/gu, ' ');
  if (numeroEnPalabras(conPeso)) return { motivo: 'número escrito en palabras' };
  return revisarNumeros(texto, permitidas);
}

/** Decide si el borrador del modelo se puede usar (todo o nada). */
export function validarBorrador(b: Borrador, ctx: ContextoSolicitud): ResultadoGuardia {
  const permitidas = cifrasPermitidas(ctx);
  if (!subirLimiteAplica(ctx) && b.opciones.subirLimite !== null) {
    return { ok: false, motivo: 'subir_limite cuando no aplica' };
  }
  const campos: [string, string, number][] = [
    ['resumen', b.resumen, MAX_RESUMEN],
    ['una_vez', b.opciones.unaVez, MAX_OPCION],
    ['rechazar', b.opciones.rechazar, MAX_OPCION],
  ];
  if (b.opciones.subirLimite !== null) campos.push(['subir_limite', b.opciones.subirLimite, MAX_OPCION]);
  let valoresResumen: number[] = [];
  for (const [nombre, texto, max] of campos) {
    const r = revisarTexto(texto, max, permitidas);
    if ('motivo' in r) return { ok: false, motivo: `${nombre}: ${r.motivo}` };
    if (nombre === 'resumen') valoresResumen = r.valores;
  }
  // El monto del pago debe aparecer en el resumen (en cualquier formato válido de cifra).
  if (!valoresResumen.includes(ctx.montoCop)) return { ok: false, motivo: 'resumen: omite el monto del pago' };
  return { ok: true };
}
