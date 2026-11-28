/**
 * QR Bre-B: lector de la cadena EMVCo Merchant-Presented con las extensiones
 * colombianas descritas en "CAMPOS QR CODE EMVCo, Estándar de industria EASPBV
 * colombianas" v1.5-2026 (ver docs/research/tecnico-llavero.md §1).
 *
 * Lector TLV y CRC propios, sin biblioteca EMVCo externa. Todo campo del pago
 * sale únicamente de la cadena, solo después de verificar su CRC, y pasa por
 * una lista blanca o una política de texto antes de devolverse.
 *
 * Este archivo no usa nada exclusivo de Node: se puede importar desde
 * cualquier entorno. El generador de muestras vive en `./generador.ts`.
 */
import { z } from 'zod';

export interface QrBreB {
  iniciacion: 'estatico' | 'dinamico'; // tag 01: 11 | 12
  llaveComercio: string; // tag 26 (única sub-llave 01 a 05) o, si no, tag 50 sub 01
  tipoLlave: 'identificacion' | 'celular' | 'correo' | 'alfanumerica' | 'merchant_id' | 'codigo_comercio';
  red: string; // tag 49 sub 01
  mcc: string; // tag 52
  moneda: '170'; // tag 53
  montoCop: number | null; // tag 54 "1245.00" → 1245; null si no viene
  pais: string; // tag 58
  nombreComercio: string; // tag 59 (máx. 25 puntos de código, saneado)
  ciudad: string; // tag 60 (máx. 15 puntos de código, saneado)
  trxid: string | null; // tag 90 sub 01
  // El tag 91 (campo de seguridad) NO se verifica ni se devuelve: el estándar no
  // dice qué se hashea, así que no es prueba de autenticidad del QR.
}

export type ErrorQr =
  | 'NO_ES_EMV'
  | 'CRC_INVALIDO'
  | 'TLV_MAL_FORMADO'
  | 'FALTA_CAMPO'
  | 'MONEDA_NO_COP'
  | 'MONTO_INVALIDO';

export type ResultadoLectura = { ok: true; qr: QrBreB } | { ok: false; error: ErrorQr; detalle: string };

/** Tipos de llave que pueden ir en el tag 26 (sub-tags 01 a 05). */
export type TipoLlaveAlias = Exclude<QrBreB['tipoLlave'], 'codigo_comercio'>;

/** Longitud máxima aceptada de la cadena completa (protección). */
export const LONGITUD_MAXIMA = 512;

/** Identificadores (sub 00) aceptados en el tag 26, según la especificación. */
export const GUI_LLAVE = ['CO.COM.RBM.LLA', 'CO.COM.CRB.LLA'] as const;
/** Identificadores (sub 00) aceptados en el tag 50, según la especificación. */
export const GUI_CODIGO_COMERCIO = ['CO.COM.RBM.CU', 'CO.COM.CRB.CU'] as const;
/** Redes de la tabla 1.4 de la especificación; el tag 49 sub 00 debe ser `CO.COM.<red>.RED`. */
export const REDES = ['ACH', 'BRC', 'CRB', 'MCCA', 'RBM', 'SVB', 'VCSS', 'VISI', 'GOU'] as const;

export const SUBTAG_LLAVE: Record<TipoLlaveAlias, string> = {
  identificacion: '01',
  celular: '02',
  correo: '03',
  alfanumerica: '04',
  merchant_id: '05',
};

const PLANTILLAS = new Set(['26', '49', '50', '51', '62', '80', '90', '91']);

// Listas blancas (A1). Lo que no cumple se rechaza, no se sanea.
const PATRON_TRXID = /^[A-Za-z0-9._-]{1,35}$/;
const PATRON_RED = /^[A-Z0-9]{2,10}$/;
const PATRON_LLAVE: Record<QrBreB['tipoLlave'], RegExp> = {
  identificacion: /^\d{3,15}$/,
  celular: /^\+?\d{7,15}$/,
  correo: /^(?=.{6,80}$)[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,24}$/,
  alfanumerica: /^[A-Za-z0-9@._+-]{1,30}$/,
  merchant_id: /^[A-Za-z0-9@._+-]{1,30}$/,
  codigo_comercio: /^[A-Za-z0-9@._+-]{1,30}$/,
};

// ---------------------------------------------------------------------------
// CRC-16/CCITT-FALSE: polinomio 0x1021, valor inicial 0xFFFF, sin reflexión,
// sin XOR final. Se calcula sobre los bytes UTF-8 de la cadena.
// ---------------------------------------------------------------------------

export function crc16(cadena: string): string {
  const bytes = new TextEncoder().encode(cadena);
  let crc = 0xffff;
  for (const byte of bytes) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

// ---------------------------------------------------------------------------
// Política de texto para nombre (59) y ciudad (60) (A2)
// ---------------------------------------------------------------------------

// Formato, control, sustitutos, uso privado, separadores de línea y párrafo,
// selectores de variación y rellenos invisibles conocidos.
const INVISIBLES =
  /[\p{Cf}\p{Cc}\p{Cs}\p{Co}\p{Zl}\p{Zp}\u{FE00}-\u{FE0F}\u{E0100}-\u{E01EF}\u{3164}\u{115F}\u{1160}\u{FFA0}\u{2800}\u{034F}]/gu;
const ESPACIOS = /\p{Zs}+/gu;
const MARCAS_DE_MAS = /(\p{M}\p{M})\p{M}+/gu;
const LETRA_O_DIGITO = /[\p{L}\p{N}]/u;

/**
 * Sanea un texto visible del QR. Devuelve null si no queda ninguna letra o dígito.
 * Emojis: se permiten (no son formato ni control) si hay además una letra o dígito;
 * como se quitan ZWJ y selectores de variación, los emojis compuestos se separan en sus partes.
 */
export function sanearTextoQr(texto: string): string | null {
  const limpio = texto
    .normalize('NFC')
    .replace(INVISIBLES, '')
    .replace(ESPACIOS, ' ')
    .replace(/ {2,}/g, ' ')
    .trim()
    .replace(MARCAS_DE_MAS, '$1')
    .normalize('NFC');
  return LETRA_O_DIGITO.test(limpio) ? limpio : null;
}

function puntosDeCodigo(texto: string): number {
  return Array.from(texto).length;
}

// ---------------------------------------------------------------------------
// TLV
// ---------------------------------------------------------------------------

interface Tlv {
  tag: string;
  valor: string;
}

type Lectura<T> = { ok: true; valor: T } | { ok: false; detalle: string };

/**
 * Lee una secuencia TLV plana: tag de 2 dígitos, longitud de 2 dígitos, valor.
 * La longitud se cuenta en unidades de la cadena de JavaScript, igual que el generador.
 */
function leerTlv(texto: string): Lectura<Tlv[]> {
  const elementos: Tlv[] = [];
  const vistos = new Set<string>();
  let pos = 0;
  while (pos < texto.length) {
    if (pos + 4 > texto.length) {
      return { ok: false, detalle: `Elemento incompleto en la posición ${pos}.` };
    }
    const tag = texto.slice(pos, pos + 2);
    const longitudTexto = texto.slice(pos + 2, pos + 4);
    if (!/^\d{2}$/.test(tag) || !/^\d{2}$/.test(longitudTexto)) {
      return { ok: false, detalle: `Tag o longitud no numéricos en la posición ${pos}.` };
    }
    const longitud = Number(longitudTexto);
    const inicio = pos + 4;
    const fin = inicio + longitud;
    if (fin > texto.length) {
      return { ok: false, detalle: `El tag ${tag} declara ${longitud} caracteres y quedan ${texto.length - inicio}.` };
    }
    if (vistos.has(tag)) {
      return { ok: false, detalle: `El tag ${tag} aparece dos veces.` };
    }
    vistos.add(tag);
    elementos.push({ tag, valor: texto.slice(inicio, fin) });
    pos = fin;
  }
  return { ok: true, valor: elementos };
}

// ---------------------------------------------------------------------------
// Lector
// ---------------------------------------------------------------------------

const PATRON_QR = /^000201[\s\S]*6304[0-9A-Fa-f]{4}$/;
const PATRON_MONTO = /^(\d{1,10})\.(\d{2})$/;

/** Indica si un texto tiene forma de cadena EMVCo (sin verificarla). */
export function pareceCodigoQr(texto: string): boolean {
  return PATRON_QR.test(texto);
}

const entradaSchema = z.string();

function fallo(error: ErrorQr, detalle: string): ResultadoLectura {
  return { ok: false, error, detalle };
}

export function leerQrBreB(cadena: string): ResultadoLectura {
  const entrada = entradaSchema.safeParse(cadena);
  if (!entrada.success) return fallo('NO_ES_EMV', 'La entrada no es texto.');
  const texto = entrada.data;

  if (texto.length > LONGITUD_MAXIMA) {
    return fallo('TLV_MAL_FORMADO', `La cadena tiene ${texto.length} caracteres; el máximo es ${LONGITUD_MAXIMA}.`);
  }
  if (!pareceCodigoQr(texto)) {
    return fallo('NO_ES_EMV', 'El texto no tiene la forma de un código QR EMVCo (000201 … 6304XXXX).');
  }

  // CRC: sobre toda la cadena hasta e incluyendo "6304".
  const sinCrc = texto.slice(0, -4);
  const crcDeclarado = texto.slice(-4).toUpperCase();
  const crcCalculado = crc16(sinCrc);
  if (crcDeclarado !== crcCalculado) {
    return fallo('CRC_INVALIDO', `El CRC no coincide (declarado ${crcDeclarado}, calculado ${crcCalculado}).`);
  }

  const raiz = leerTlv(texto);
  if (!raiz.ok) return fallo('TLV_MAL_FORMADO', raiz.detalle);
  const ultimo = raiz.valor[raiz.valor.length - 1];
  if (!ultimo || ultimo.tag !== '63' || ultimo.valor.length !== 4) {
    return fallo('TLV_MAL_FORMADO', 'El tag 63 (CRC) debe ser el último elemento y tener 4 caracteres.');
  }

  const campos = new Map<string, string>();
  const plantillas = new Map<string, Map<string, string>>();
  for (const { tag, valor } of raiz.valor) {
    campos.set(tag, valor);
    if (PLANTILLAS.has(tag)) {
      const sub = leerTlv(valor);
      if (!sub.ok) return fallo('TLV_MAL_FORMADO', `Plantilla ${tag}: ${sub.detalle}`);
      plantillas.set(tag, new Map(sub.valor.map((e) => [e.tag, e.valor])));
    }
  }

  // Obligatorios: 00, 01, 49, 52, 53, 58, 59, 60, 63 y una llave (26 o 50).
  for (const tag of ['00', '01', '49', '52', '53', '58', '59', '60', '63']) {
    if (!campos.has(tag)) return fallo('FALTA_CAMPO', `Falta el tag ${tag}.`);
  }
  if (campos.get('00') !== '01') return fallo('FALTA_CAMPO', 'El tag 00 debe ser "01".');

  const valor01 = campos.get('01');
  let iniciacion: QrBreB['iniciacion'];
  if (valor01 === '11') iniciacion = 'estatico';
  else if (valor01 === '12') iniciacion = 'dinamico';
  else return fallo('TLV_MAL_FORMADO', 'El tag 01 debe ser "11" (estático) o "12" (dinámico).');

  const red49 = plantillas.get('49');
  const red = red49?.get('01');
  if (!red) return fallo('FALTA_CAMPO', 'Falta la red del adquirente (tag 49 sub 01).');
  if (!PATRON_RED.test(red) || !(REDES as readonly string[]).includes(red)) {
    return fallo('TLV_MAL_FORMADO', 'La red del adquirente (tag 49 sub 01) no es una red conocida.');
  }
  if (red49?.get('00') !== `CO.COM.${red}.RED`) {
    return fallo('TLV_MAL_FORMADO', 'El identificador del tag 49 (sub 00) no corresponde a la red.');
  }

  const llave = extraerLlave(plantillas);
  if (!llave.ok) return fallo(llave.error, llave.detalle);

  const mcc = campos.get('52') ?? '';
  if (!/^\d{4}$/.test(mcc)) return fallo('TLV_MAL_FORMADO', 'El MCC (tag 52) debe tener 4 dígitos.');

  if (campos.get('53') !== '170') {
    return fallo('MONEDA_NO_COP', `La moneda (tag 53) es "${campos.get('53') ?? ''}"; solo se acepta 170 (COP).`);
  }

  let montoCop: number | null = null;
  const monto = campos.get('54');
  if (monto !== undefined) {
    const partes = PATRON_MONTO.exec(monto);
    if (!partes) return fallo('MONTO_INVALIDO', 'El monto (tag 54) debe tener la forma 1245.00.');
    if (partes[2] !== '00') return fallo('MONTO_INVALIDO', 'El monto (tag 54) debe ser en pesos enteros (.00).');
    montoCop = Number(partes[1]);
    if (!Number.isSafeInteger(montoCop) || montoCop <= 0) {
      return fallo('MONTO_INVALIDO', 'El monto (tag 54) debe ser mayor que cero.');
    }
  }

  const pais = campos.get('58') ?? '';
  if (!/^[A-Z]{2}$/.test(pais)) return fallo('TLV_MAL_FORMADO', 'El país (tag 58) debe tener 2 letras.');

  const nombreComercio = sanearTextoQr(campos.get('59') ?? '');
  if (nombreComercio === null || puntosDeCodigo(nombreComercio) > 25) {
    return fallo('TLV_MAL_FORMADO', 'El nombre del comercio (tag 59) debe tener una letra o dígito y máximo 25 caracteres.');
  }
  const ciudad = sanearTextoQr(campos.get('60') ?? '');
  if (ciudad === null || puntosDeCodigo(ciudad) > 15) {
    return fallo('TLV_MAL_FORMADO', 'La ciudad (tag 60) debe tener una letra o dígito y máximo 15 caracteres.');
  }

  const trxid = plantillas.get('90')?.get('01') ?? null;
  if (trxid !== null && !PATRON_TRXID.test(trxid)) {
    return fallo('TLV_MAL_FORMADO', 'El consecutivo (tag 90 sub 01) debe tener de 1 a 35 letras, dígitos, ".", "_" o "-".');
  }

  // El tag 91 no se verifica (ver comentario en QrBreB).

  return {
    ok: true,
    qr: {
      iniciacion,
      llaveComercio: llave.valor,
      tipoLlave: llave.tipo,
      red,
      mcc,
      moneda: '170',
      montoCop,
      pais,
      nombreComercio,
      ciudad,
      trxid,
    },
  };
}

type LecturaLlave =
  | { ok: true; tipo: QrBreB['tipoLlave']; valor: string }
  | { ok: false; error: ErrorQr; detalle: string };

function extraerLlave(plantillas: Map<string, Map<string, string>>): LecturaLlave {
  const alias = plantillas.get('26');
  if (alias) {
    if (!(GUI_LLAVE as readonly string[]).includes(alias.get('00') ?? '')) {
      return { ok: false, error: 'TLV_MAL_FORMADO', detalle: 'El identificador del tag 26 (sub 00) no es el esperado.' };
    }
    const presentes = (Object.entries(SUBTAG_LLAVE) as Array<[TipoLlaveAlias, string]>).filter(([, sub]) =>
      alias.has(sub),
    );
    if (presentes.length > 1) {
      return { ok: false, error: 'TLV_MAL_FORMADO', detalle: 'El tag 26 trae más de una sub-llave.' };
    }
    const unica = presentes[0];
    if (unica) {
      const [tipo, sub] = unica;
      return validarLlave(tipo, alias.get(sub) ?? '');
    }
  }
  const codigo = plantillas.get('50');
  if (codigo) {
    if (!(GUI_CODIGO_COMERCIO as readonly string[]).includes(codigo.get('00') ?? '')) {
      return { ok: false, error: 'TLV_MAL_FORMADO', detalle: 'El identificador del tag 50 (sub 00) no es el esperado.' };
    }
    const valor = codigo.get('01');
    if (valor !== undefined) return validarLlave('codigo_comercio', valor);
  }
  return {
    ok: false,
    error: 'FALTA_CAMPO',
    detalle: 'Falta la llave del comercio (tag 26 sub 01 a 05 o tag 50 sub 01).',
  };
}

function validarLlave(tipo: QrBreB['tipoLlave'], valor: string): LecturaLlave {
  if (!PATRON_LLAVE[tipo].test(valor)) {
    return { ok: false, error: 'TLV_MAL_FORMADO', detalle: `La llave del comercio no tiene un formato válido de ${tipo}.` };
  }
  return { ok: true, tipo, valor };
}
