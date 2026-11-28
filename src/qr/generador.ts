/**
 * Generador de cadenas QR Bre-B para las muestras de la demo y los tests.
 * Usa `node:crypto` para el tag 91, por eso vive aparte del lector (`./brebe.ts`).
 */
import { createHash } from 'node:crypto';
import { GUI_CODIGO_COMERCIO, GUI_LLAVE, LONGITUD_MAXIMA, SUBTAG_LLAVE, crc16, type TipoLlaveAlias } from './brebe';

/** Datos para construir una cadena. */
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

function codificar(tag: string, valor: string): string {
  if (!/^\d{2}$/.test(tag)) throw new Error(`Tag inválido: ${tag}`);
  if (valor.length > 99) throw new Error(`El valor del tag ${tag} supera 99 caracteres.`);
  return `${tag}${String(valor.length).padStart(2, '0')}${valor}`;
}

function codificarPlantilla(tag: string, subcampos: ReadonlyArray<readonly [string, string]>): string {
  return codificar(tag, subcampos.map(([sub, valor]) => codificar(sub, valor)).join(''));
}

/**
 * Tag 91: SHA-256 (hex en mayúsculas) de la cadena sin los tags 91 ni 63.
 * CONVENCIÓN NUESTRA: la especificación EASPBV v1.5-2026 pide un hash SHA-256
 * en el tag 91 pero no dice qué se hashea. Es un campo NO VERIFICADO: el lector
 * no lo comprueba y no es prueba de autenticidad.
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
        ['00', GUI_CODIGO_COMERCIO[0]],
        ['01', campos.llave.valor],
      ]),
    );
  } else {
    partes.push(
      codificarPlantilla('26', [
        ['00', GUI_LLAVE[0]],
        [SUBTAG_LLAVE[campos.llave.tipo], campos.llave.valor],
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
