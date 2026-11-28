/**
 * QR Bre-B: lector y generador de la cadena EMVCo Merchant-Presented con las
 * extensiones colombianas descritas en "CAMPOS QR CODE EMVCo, Estándar de
 * industria EASPBV colombianas" v1.5-2026 (ver docs/research/tecnico-llavero.md §1).
 *
 * Lector TLV y CRC propios, sin biblioteca EMVCo externa. Todo campo del pago
 * sale únicamente de la cadena, y solo después de verificar su CRC.
 */
import { createHash } from 'node:crypto';
import { z } from 'zod';

export interface QrBreB {
  iniciacion: 'estatico' | 'dinamico'; // tag 01: 11 | 12
  llaveComercio: string; // tag 26 (primera sub-llave 01 a 05 presente) o, si no, tag 50 sub 01
  tipoLlave: 'identificacion' | 'celular' | 'correo' | 'alfanumerica' | 'merchant_id' | 'codigo_comercio';
  red: string; // tag 49 sub 01
  mcc: string; // tag 52
  moneda: '170'; // tag 53
  montoCop: number | null; // tag 54 "1245.00" → 1245; null si no viene
  pais: string; // tag 58
  nombreComercio: string; // tag 59 (máx. 25)
  ciudad: string; // tag 60 (máx. 15)
  trxid: string | null; // tag 90 sub 01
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

/** Datos para construir una cadena (las muestras de la demo y los tests). */
export interface CamposMuestra {
  iniciacion: 'estatico' | 'dinamico';
  llave: { tipo: TipoLlaveAlias; valor: string } | { tipo: 'codigo_comercio'; valor: string };
  red: string; // tag 49 sub 01, p. ej. "ACH"
  mcc: string; // 4 dígitos
  montoCop: number | null; // pesos enteros; null = sin tag 54
  pais: string; // 2 letras
  nombreComercio: string; // máx. 25
  ciudad: string; // máx. 15
  codigoPostal?: string; // tag 61
  terminal?: string; // tag 62 sub 07
  canal?: string; // tag 80 sub 01, p. ej. "POS"
  trxid?: string; // tag 90 sub 01
  /** Añade el tag 91 con SHA-256 (convención nuestra, ver `hashSeguridad`). */
  seguridad?: boolean;
}

/** Longitud máxima aceptada de la cadena completa (protección). */
export const LONGITUD_MAXIMA = 512;

const PLANTILLAS = new Set(['26', '49', '50', '51', '62', '80', '90', '91']);

const SUBTAG_A_TIPO: ReadonlyArray<readonly [string, TipoLlaveAlias]> = [
  ['01', 'identificacion'],
  ['02', 'celular'],
  ['03', 'correo'],
  ['04', 'alfanumerica'],
  ['05', 'merchant_id'],
];

const TIPO_A_SUBTAG: Record<TipoLlaveAlias, string> = {
  identificacion: '01',
  celular: '02',
  correo: '03',
  alfanumerica: '04',
  merchant_id: '05',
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
// TLV
// ---------------------------------------------------------------------------

interface Tlv {
  tag: string;
  valor: string;
}

type Lectura<T> = { ok: true; valor: T } | { ok: false; detalle: string };

/** Lee una secuencia TLV plana: tag de 2 dígitos, longitud de 2 dígitos, valor. */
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

function codificar(tag: string, valor: string): string {
  if (!/^\d{2}$/.test(tag)) throw new Error(`Tag inválido: ${tag}`);
  if (valor.length > 99) throw new Error(`El valor del tag ${tag} supera 99 caracteres.`);
  return `${tag}${String(valor.length).padStart(2, '0')}${valor}`;
}

function codificarPlantilla(tag: string, subcampos: ReadonlyArray<readonly [string, string]>): string {
  return codificar(tag, subcampos.map(([sub, valor]) => codificar(sub, valor)).join(''));
}

// ---------------------------------------------------------------------------
// Lector
// ---------------------------------------------------------------------------

const PATRON_QR = /^000201[\s\S]*6304[0-9A-Fa-f]{4}$/;
const PATRON_MONTO = /^(\d{1,10})\.(\d{2})$/;
// Se quitan de los tags 59 y 60: controles C0, DEL y C1; anchura cero y marcas
// de dirección (U+200B-U+200F); separadores de línea y párrafo (U+2028, U+2029);
// incrustaciones y anulaciones bidi (U+202A-U+202E); unión de palabras e
// aislamientos bidi (U+2060-U+2069); y BOM (U+FEFF).
const CONTROL = /[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u2028\u2029\u202A-\u202E\u2060-\u2069\uFEFF]/g;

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

  const red = plantillas.get('49')?.get('01');
  if (!red) return fallo('FALTA_CAMPO', 'Falta la red del adquirente (tag 49 sub 01).');

  const llave = extraerLlave(plantillas);
  if (!llave) return fallo('FALTA_CAMPO', 'Falta la llave del comercio (tag 26 sub 01 a 05 o tag 50 sub 01).');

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

  const nombreComercio = sinControl(campos.get('59') ?? '');
  const ciudad = sinControl(campos.get('60') ?? '');
  if (nombreComercio.length === 0 || nombreComercio.length > 25) {
    return fallo('TLV_MAL_FORMADO', 'El nombre del comercio (tag 59) debe tener entre 1 y 25 caracteres.');
  }
  if (ciudad.length === 0 || ciudad.length > 15) {
    return fallo('TLV_MAL_FORMADO', 'La ciudad (tag 60) debe tener entre 1 y 15 caracteres.');
  }

  const trxid = plantillas.get('90')?.get('01') ?? null;
  if (trxid !== null && (trxid.length < 1 || trxid.length > 35)) {
    return fallo('TLV_MAL_FORMADO', 'El consecutivo (tag 90 sub 01) debe tener entre 1 y 35 caracteres.');
  }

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

function extraerLlave(
  plantillas: Map<string, Map<string, string>>,
): { tipo: QrBreB['tipoLlave']; valor: string } | null {
  const alias = plantillas.get('26');
  if (alias) {
    for (const [sub, tipo] of SUBTAG_A_TIPO) {
      const valor = alias.get(sub);
      if (valor) return { tipo, valor };
    }
  }
  const codigo = plantillas.get('50')?.get('01');
  if (codigo) return { tipo: 'codigo_comercio', valor: codigo };
  return null;
}

function sinControl(texto: string): string {
  return texto.replace(CONTROL, '');
}

// ---------------------------------------------------------------------------
// Generador
// ---------------------------------------------------------------------------

/**
 * Tag 91: SHA-256 (hex en mayúsculas) de la cadena sin los tags 91 ni 63.
 * CONVENCIÓN NUESTRA: la especificación EASPBV v1.5-2026 pide un hash SHA-256
 * en el tag 91 pero no dice qué se hashea. El lector no lo valida.
 */
export function hashSeguridad(cadenaSin91Ni63: string): string {
  return createHash('sha256').update(cadenaSin91Ni63, 'utf8').digest('hex').toUpperCase();
}

/** Construye la cadena EMVCo en orden de tags y añade el CRC (tag 63). */
export function construirQrBreB(campos: CamposMuestra): string {
  if (!/^\d{4}$/.test(campos.mcc)) throw new Error('El MCC debe tener 4 dígitos.');
  if (!/^[A-Z]{2}$/.test(campos.pais)) throw new Error('El país debe tener 2 letras.');
  if (campos.nombreComercio.length < 1 || campos.nombreComercio.length > 25) {
    throw new Error('El nombre del comercio debe tener entre 1 y 25 caracteres.');
  }
  if (campos.ciudad.length < 1 || campos.ciudad.length > 15) {
    throw new Error('La ciudad debe tener entre 1 y 15 caracteres.');
  }
  if (campos.montoCop !== null && (!Number.isSafeInteger(campos.montoCop) || campos.montoCop <= 0)) {
    throw new Error('El monto debe ser un entero de pesos mayor que cero.');
  }
  if (campos.montoCop !== null && String(campos.montoCop).length > 10) {
    throw new Error('El monto supera 10 dígitos.');
  }

  const partes: string[] = [codificar('00', '01'), codificar('01', campos.iniciacion === 'estatico' ? '11' : '12')];

  if (campos.llave.tipo === 'codigo_comercio') {
    partes.push(
      codificarPlantilla('50', [
        ['00', 'CO.COM.RBM.CU'],
        ['01', campos.llave.valor],
      ]),
    );
  } else {
    partes.push(
      codificarPlantilla('26', [
        ['00', 'CO.COM.RBM.LLA'],
        [TIPO_A_SUBTAG[campos.llave.tipo], campos.llave.valor],
      ]),
    );
  }

  partes.push(
    codificarPlantilla('49', [
      ['00', `CO.COM.${campos.red}.RED`],
      ['01', campos.red],
    ]),
  );
  partes.push(codificar('52', campos.mcc));
  partes.push(codificar('53', '170'));
  if (campos.montoCop !== null) partes.push(codificar('54', `${campos.montoCop}.00`));
  partes.push(codificar('58', campos.pais));
  partes.push(codificar('59', campos.nombreComercio));
  partes.push(codificar('60', campos.ciudad));
  if (campos.codigoPostal !== undefined) partes.push(codificar('61', campos.codigoPostal));
  if (campos.terminal !== undefined) partes.push(codificarPlantilla('62', [['07', campos.terminal]]));
  if (campos.canal !== undefined) {
    partes.push(
      codificarPlantilla('80', [
        ['00', 'CO.COM.RBM.CANAL'],
        ['01', campos.canal],
      ]),
    );
  }
  if (campos.trxid !== undefined) {
    partes.push(
      codificarPlantilla('90', [
        ['00', 'CO.COM.RED.TRXID'],
        ['01', campos.trxid],
      ]),
    );
  }
  if (campos.seguridad) {
    partes.push(
      codificarPlantilla('91', [
        ['00', 'CO.COM.RBM.SEC'],
        ['01', hashSeguridad(partes.join(''))],
      ]),
    );
  }

  const sinCrc = `${partes.join('')}6304`;
  const cadena = `${sinCrc}${crc16(sinCrc)}`;
  if (cadena.length > LONGITUD_MAXIMA) throw new Error(`La cadena supera ${LONGITUD_MAXIMA} caracteres.`);
  return cadena;
}
