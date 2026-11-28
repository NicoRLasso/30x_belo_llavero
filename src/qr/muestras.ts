/**
 * Cuatro QR de muestra para la demo. Comercios, llaves y consecutivos son
 * inventados; las cadenas se construyen con el formato de la especificación
 * pública EASPBV v1.5-2026. No son QR de comercios reales ni están certificados.
 */
import { construirQrBreB, type CamposMuestra } from './generador';

export type IdMuestra = 'don-jose' | 'drogueria' | 'licorera' | 'panaderia';

export interface MuestraQr {
  id: IdMuestra;
  /** Paso del recorrido de la demo en que se usa. */
  paso: string;
  /** Descripción corta del tipo de QR. */
  tipo: string;
  campos: CamposMuestra;
}

const comunes = {
  red: 'ACH',
  pais: 'CO',
  ciudad: 'PEREIRA',
  codigoPostal: '660001',
  canal: 'POS',
  seguridad: true,
} as const;

export const MUESTRAS: readonly MuestraQr[] = [
  {
    id: 'don-jose',
    paso: '2',
    tipo: 'Estático híbrido (con monto)',
    campos: {
      ...comunes,
      iniciacion: 'estatico',
      llave: { tipo: 'merchant_id', valor: 'DEMO0000001' },
      mcc: '5411',
      montoCop: 35000,
      nombreComercio: 'TIENDA DON JOSE',
      terminal: 'T001',
    },
  },
  {
    id: 'drogueria',
    paso: '4',
    tipo: 'Dinámico',
    campos: {
      ...comunes,
      iniciacion: 'dinamico',
      llave: { tipo: 'merchant_id', valor: 'DEMO0000002' },
      mcc: '5912',
      montoCop: 186000,
      nombreComercio: 'DROGUERIA SAN RAFAEL',
      terminal: 'T002',
      trxid: 'DEMO20261128000001',
    },
  },
  {
    id: 'licorera',
    paso: '5',
    tipo: 'Estático híbrido (con monto)',
    campos: {
      ...comunes,
      iniciacion: 'estatico',
      llave: { tipo: 'merchant_id', valor: 'DEMO0000003' },
      mcc: '5921',
      montoCop: 60000,
      nombreComercio: 'LICORERA LA 30',
      terminal: 'T003',
    },
  },
  {
    id: 'panaderia',
    paso: 'respaldo: QR sin monto',
    tipo: 'Estático (sin monto)',
    campos: {
      ...comunes,
      iniciacion: 'estatico',
      llave: { tipo: 'merchant_id', valor: 'DEMO0000004' },
      mcc: '5462',
      montoCop: null,
      nombreComercio: 'PANADERIA LA ESPIGA',
      terminal: 'T004',
    },
  },
];

export function cadenaMuestra(muestra: MuestraQr): string {
  return construirQrBreB(muestra.campos);
}
