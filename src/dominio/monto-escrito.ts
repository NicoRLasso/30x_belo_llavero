/**
 * Valor que la persona escribe a mano en el chat (S-133). Función pura, sin IA.
 *
 * Regla dura: nunca se devuelve un valor distinto al que la persona quiso
 * decir; ante cualquier duda (varias cifras, decimales, separadores mezclados,
 * números en palabras, otra moneda) se pide de nuevo. Un resultado
 * `pedir_de_nuevo` no lleva valor: el tipo no lo permite.
 *
 * No reemplaza a `leerMontoCop` (`dinero.ts`), que usa la bandeja del panel.
 */
import { numeroEnPalabras } from '@/ia/numeros-en-palabras';
import { MAX_MONTO_TRANSACCION_COP } from './reglas';

export const MIN_MONTO_ESCRITO_COP = 1_000;

export type MotivoMontoEscrito =
  | 'sin_numero'
  | 'varios_numeros'
  | 'decimales'
  | 'en_palabras'
  | 'otra_moneda'
  | 'bajo_minimo'
  | 'muy_alto';

export type ResultadoMonto =
  | { tipo: 'ok'; cop: number }
  | { tipo: 'pedir_de_nuevo'; motivo: MotivoMontoEscrito };

const LONGITUD_MAXIMA = 100;
/** Cifra: dígitos con un solo separador (. o ,) entre dígitos. Un punto final de oración no entra. */
const CIFRA = /\d(?:[.,]?\d)*/g;
const MULTIPLICADOR = /^\s*(millones|millon|mil|lucas|luca|k)(?![a-z])/;
/** "18 mil 500": el resto va con exactamente tres dígitos (con menos sería ambiguo: "18 mil 50"). */
const COMPUESTO = /^\s+(\d{3})(?!\d|[.,]\d)/;
const OTRA_MONEDA = /(?<![a-z])(?:usd|us\$|dolar|dolares|euro|euros)(?![a-z])/;
const SIGNO_MENOS = /(?<![\w])[-−]\s?\d/;

const FACTOR: Record<string, number> = {
  mil: 1_000,
  k: 1_000,
  luca: 1_000,
  lucas: 1_000,
  millon: 1_000_000,
  millones: 1_000_000,
};

type Cifra = { tipo: 'entero' | 'miles'; n: number } | { tipo: 'invalida' };

/** Clasifica una cifra: entero plano, miles bien agrupados (con `,00`/`.00` final opcional) o inválida. */
function clasificarCifra(f: string): Cifra {
  const base = f.replace(/[.,]00$/, '');
  if (/^\d+$/.test(base)) {
    // Más de 12 dígitos: fuera de rango sin convertir (evita perder precisión).
    if (base.length > 12) return { tipo: 'miles', n: Number.POSITIVE_INFINITY };
    return { tipo: base === f ? 'entero' : 'miles', n: Number(base) };
  }
  if (/^\d{1,3}(?:\.\d{3})+$/.test(base)) return { tipo: 'miles', n: Number(base.replaceAll('.', '')) };
  if (/^\d{1,3}(?:,\d{3})+$/.test(base)) return { tipo: 'miles', n: Number(base.replaceAll(',', '')) };
  return { tipo: 'invalida' };
}

type Expresion = { valor: number } | { decimales: true };

export function leerMontoEscrito(texto: string): ResultadoMonto {
  const t = texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .slice(0, LONGITUD_MAXIMA);

  const expresiones: Expresion[] = [];
  // Texto para los detectores de palabras: sin los multiplicadores que pertenecen a una cifra.
  const libre: string[] = [];
  let desde = 0;

  for (const m of t.matchAll(CIFRA)) {
    if (m.index < desde) continue; // ya consumida por una forma compuesta
    const cifra = clasificarCifra(m[0]);
    let fin = m.index + m[0].length;
    let valor = cifra.tipo === 'invalida' ? Number.NaN : cifra.n;
    let decimales = cifra.tipo === 'invalida';

    libre.push(t.slice(desde, fin));
    const mult = MULTIPLICADOR.exec(t.slice(fin));
    const palabra = mult?.[1];
    if (mult && palabra) {
      fin += mult[0].length;
      if (cifra.tipo !== 'entero') {
        // "18.5 mil", "18.500 mil", "18.500 k": no se adivina qué quiso decir.
        decimales = true;
      } else {
        valor = cifra.n * (FACTOR[palabra] ?? Number.NaN);
        const comp = palabra === 'mil' ? COMPUESTO.exec(t.slice(fin)) : null;
        if (comp?.[1]) {
          valor += Number(comp[1]);
          fin += comp[0].length;
        }
      }
    }
    expresiones.push(decimales ? { decimales: true } : { valor });
    desde = fin;
  }
  libre.push(t.slice(desde));

  const textoLibre = libre.join(' ');
  if (numeroEnPalabras(textoLibre.replace(/[^a-z0-9$]+/g, ' ')) !== null) return pedir('en_palabras');
  if (OTRA_MONEDA.test(textoLibre)) return pedir('otra_moneda');
  if (SIGNO_MENOS.test(t)) return pedir('sin_numero');

  if (expresiones.length === 0) return pedir('sin_numero');
  const [unica] = expresiones;
  if (expresiones.length > 1 || !unica) return pedir('varios_numeros');
  if ('decimales' in unica) return pedir('decimales');

  const cop = unica.valor;
  if (!Number.isSafeInteger(cop)) return pedir('muy_alto');
  if (cop < MIN_MONTO_ESCRITO_COP) return pedir('bajo_minimo');
  if (cop > MAX_MONTO_TRANSACCION_COP) return pedir('muy_alto');
  return { tipo: 'ok', cop };
}

function pedir(motivo: MotivoMontoEscrito): ResultadoMonto {
  return { tipo: 'pedir_de_nuevo', motivo };
}
