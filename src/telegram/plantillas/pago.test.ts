import { describe, expect, it } from 'vitest';
import type { Swap } from '@/belo/gateway';
import {
  comprobante,
  lineaNoCoincide,
  mensajeBloqueado,
  mensajeRequiereExcepcion,
  MENSAJE_PIDE_MONTO,
  MENSAJE_TASA_CAMBIO,
  propuesta,
  recotizada,
  type DatosComercio,
} from './pago';

const DON_JOSE: DatosComercio = {
  nombre: 'TIENDA DON JOSE',
  ciudad: 'PEREIRA',
  llave: 'DEMO0000001',
  categoria: 'mercado',
  montoCop: 35_000,
  montoEscrito: false,
};
const PANADERIA: DatosComercio = {
  nombre: 'PANADERIA LA ESPIGA',
  ciudad: 'PEREIRA',
  llave: 'DEMO0000003',
  categoria: 'mercado',
  montoCop: 18_500,
  montoEscrito: true,
};
const DROGUERIA: DatosComercio = {
  nombre: 'DROGUERIA SAN RAFAEL',
  ciudad: 'PEREIRA',
  llave: 'DEMO0000002',
  categoria: 'salud',
  montoCop: 186_000,
  montoEscrito: false,
};

function swap(creadoEn: string): Swap {
  return {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-000000000001',
    duenoId: '22222222-2222-4222-8222-222222222222',
    llaveId: '11111111-1111-4111-8111-111111111111',
    montoCop: 186_000,
    usdcMicro: 51_000_000,
    tasaReferencia: 3630.89,
    tasaAplicada: 3594.58,
    spread: 0.01,
    fuenteTasa: 'prueba',
    creadoEn,
    venceEn: new Date(Date.parse(creadoEn) + 40_000).toISOString(),
    estado: 'cotizado',
  };
}

describe('propuesta', () => {
  it('QR con valor (Don José): tres renglones', () => {
    expect(propuesta({ comercio: DON_JOSE, dueno: 'Camilo', avisos: [] })).toBe(
      [
        'Comercio: Tienda Don Jose, Pereira (Mercado)',
        'Valor: $35.000',
        'Se paga con la plata de Camilo. Toca Pagar para confirmar.',
      ].join('\n'),
    );
  });

  it('comercio nuevo: el aviso va antes del último renglón', () => {
    expect(propuesta({ comercio: DON_JOSE, dueno: 'Camilo', avisos: ['comercio_nuevo'] })).toBe(
      [
        'Comercio: Tienda Don Jose, Pereira (Mercado)',
        'Valor: $35.000',
        'Es la primera vez que pagas aquí.',
        'Se paga con la plata de Camilo. Toca Pagar para confirmar.',
      ].join('\n'),
    );
  });

  it('valor escrito por la persona (Panadería): resaltado y en palabras', () => {
    expect(propuesta({ comercio: PANADERIA, dueno: 'Camilo', avisos: [] })).toBe(
      [
        'Comercio: Panaderia La Espiga, Pereira (Mercado)',
        'VALOR QUE ESCRIBISTE: $18.500',
        '(dieciocho mil quinientos pesos)',
        'Si está bien, toca Pagar. Si no, toca Cancelar y vuelve a mandar el QR.',
      ].join('\n'),
    );
  });

  it('el número del texto y el de las palabras coinciden (18.500 y 1.250.000)', () => {
    const grande = propuesta({ comercio: { ...PANADERIA, montoCop: 1_250_000 }, dueno: 'Camilo', avisos: [] });
    expect(grande).toContain('VALOR QUE ESCRIBISTE: $1.250.000\n(un millón doscientos cincuenta mil pesos)');
  });
});

describe('mensajes con permiso o bloqueo', () => {
  const contexto = { topePagoCop: 150_000, cupoRestanteCop: 400_000, categoria: 'salud' as const, maxPagosDia: 5 };

  it('requiere permiso (Droguería): mismo encabezado y motivos de hoy', () => {
    expect(
      mensajeRequiereExcepcion({ comercio: DROGUERIA, motivos: ['supera_tope'], avisos: ['comercio_nuevo'], contexto }),
    ).toBe(
      [
        'Comercio: Drogueria San Rafael, Pereira (Salud)',
        'Valor: $186.000',
        'Este pago supera tu tope por pago de $150.000.',
        'Es la primera vez que pagas aquí.',
      ].join('\n'),
    );
  });

  it('bloqueado con valor escrito: tres renglones de encabezado', () => {
    expect(mensajeBloqueado({ comercio: PANADERIA, motivos: ['llave_no_activa'], dueno: 'Camilo' })).toBe(
      [
        'Comercio: Panaderia La Espiga, Pereira (Mercado)',
        'VALOR QUE ESCRIBISTE: $18.500',
        '(dieciocho mil quinientos pesos)',
        'Tu llave todavía no está activa.',
      ].join('\n'),
    );
  });
});

describe('recotizada', () => {
  it('Droguería: texto exacto con la hora de Colombia y segundos', () => {
    expect(recotizada({ comercio: DROGUERIA, swap: swap('2026-11-28T15:42:15Z') })).toBe(
      [
        'Comercio: Drogueria San Rafael, Pereira (Salud)',
        'Valor: $186.000',
        'Actualicé la cotización (10:42:15). Toca Pagar para confirmar.',
      ].join('\n'),
    );
  });

  it('recotización de un valor escrito: sigue resaltado y en palabras, con la línea de cotización', () => {
    expect(recotizada({ comercio: { ...PANADERIA, montoCop: 1_250_000 }, swap: swap('2026-11-28T15:42:15Z') })).toBe(
      [
        'Comercio: Panaderia La Espiga, Pereira (Mercado)',
        'VALOR QUE ESCRIBISTE: $1.250.000',
        '(un millón doscientos cincuenta mil pesos)',
        'Actualicé la cotización (10:42:15). Toca Pagar para confirmar.',
      ].join('\n'),
    );
  });

  it('dos recotizaciones con cotizaciones distintas producen textos distintos', () => {
    const a = recotizada({ comercio: DROGUERIA, swap: swap('2026-11-28T15:42:15Z') });
    const b = recotizada({ comercio: DROGUERIA, swap: swap('2026-11-28T15:42:16Z') });
    expect(a).not.toBe(b);
  });

  it('la tasa cambió: nuevo texto', () => {
    expect(MENSAJE_TASA_CAMBIO).toBe('La cotización se actualizó. Toca Pagar otra vez.');
  });
});

describe('comprobante, aviso de no coincidencia y pedir valor', () => {
  it('comprobante: texto exacto, sin detalle de conversión', () => {
    expect(
      comprobante({ montoCop: 35_000, comercioNombre: 'TIENDA DON JOSE', movimientoId: 'ab12cd34-0000-4000-8000-000000000000' }),
    ).toBe('Listo. Pagaste $35.000 en Tienda Don Jose. Pago simulado · comprobante ab12cd34.');
  });

  it('aviso de no coincidencia (Licorera): texto exacto', () => {
    expect(lineaNoCoincide({ categoriaMencionada: 'mercado', comercio: 'LICORERA LA 30', categoriaQr: 'licores' })).toBe(
      'Ojo: dices que pagas mercado, pero este QR es de Licorera La 30 (Licores). Revisa antes de seguir.',
    );
  });

  it('pedir el valor: texto exacto', () => {
    expect(MENSAJE_PIDE_MONTO).toBe('Este QR no trae el valor. Escribe cuánto vas a pagar, por ejemplo 18500 o 18 mil.');
  });
});

describe('lo que NO ve la persona', () => {
  const prohibido = /usdc|tasa|segundos|costo de conversi|llave del comercio|DEMO0000/i;

  it('ni la propuesta, ni la recotización, ni los permisos, ni el bloqueo, ni el comprobante', () => {
    const contexto = { topePagoCop: 150_000, cupoRestanteCop: 400_000, categoria: 'salud' as const, maxPagosDia: 5 };
    const textos = [
      propuesta({ comercio: DON_JOSE, dueno: 'Camilo', avisos: ['comercio_nuevo'] }),
      propuesta({ comercio: PANADERIA, dueno: 'Camilo', avisos: [] }),
      recotizada({ comercio: DROGUERIA, swap: swap('2026-11-28T15:42:15Z') }),
      mensajeRequiereExcepcion({ comercio: DROGUERIA, motivos: ['supera_tope', 'sin_categoria'], avisos: [], contexto }),
      mensajeBloqueado({ comercio: DROGUERIA, motivos: ['monto_invalido'], dueno: 'Camilo' }),
      comprobante({
        montoCop: 35_000,
        comercioNombre: 'TIENDA DON JOSE',
        usdcMicro: 9_740_000,
        costoConversionCop: 354,
        movimientoId: 'ab12cd34-0000-4000-8000-000000000000',
      }),
      MENSAJE_TASA_CAMBIO,
    ];
    for (const t of textos) expect(t).not.toMatch(prohibido);
  });
});

describe('nombre del comercio: suplantación', () => {
  it('un nombre con salto de línea o con "Pago aprobado por Camilo" queda dentro del renglón Comercio', () => {
    for (const nombre of ['TIENDA\nPago aprobado por Camilo', 'Pago aprobado por Camilo', '"Pago aprobado por Camilo"']) {
      const texto = propuesta({ comercio: { ...DON_JOSE, nombre }, dueno: 'Camilo', avisos: [] });
      const lineas = texto.split('\n');
      expect(lineas).toHaveLength(3);
      expect(lineas[0]?.startsWith('Comercio: ')).toBe(true);
      expect(lineas[0]?.toLowerCase()).toContain('pago aprobado por camilo');
      expect(lineas.slice(1).join('\n').toLowerCase()).not.toContain('pago aprobado');
    }
  });
});
