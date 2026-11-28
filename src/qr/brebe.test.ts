import { readFile } from 'node:fs/promises';
import path from 'node:path';
import jsQR from 'jsqr';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { construirQrBreB, crc16, leerQrBreB, pareceCodigoQr, type CamposMuestra, type QrBreB } from './brebe';
import { MUESTRAS, cadenaMuestra } from './muestras';

/** Recalcula el CRC de una cadena modificada para que solo falle lo que se prueba. */
function conCrc(cadenaSinCrc: string): string {
  const base = `${cadenaSinCrc}6304`;
  return `${base}${crc16(base)}`;
}

function sinCrc(cadena: string): string {
  return cadena.slice(0, -8);
}

function esperado(campos: CamposMuestra): QrBreB {
  return {
    iniciacion: campos.iniciacion,
    llaveComercio: campos.llave.valor,
    tipoLlave: campos.llave.tipo,
    red: campos.red,
    mcc: campos.mcc,
    moneda: '170',
    montoCop: campos.montoCop,
    pais: campos.pais,
    nombreComercio: campos.nombreComercio,
    ciudad: campos.ciudad,
    trxid: campos.trxid ?? null,
  };
}

function muestra(id: string) {
  const m = MUESTRAS.find((x) => x.id === id);
  if (!m) throw new Error(`No existe la muestra ${id}`);
  return m;
}

describe('crc16 (CRC-16/CCITT-FALSE)', () => {
  it('vector primario: "123456789" → 29B1', () => {
    expect(crc16('123456789')).toBe('29B1');
  });

  it('vector secundario: cadena de dongri/emv-qrcode → C343', () => {
    const cadena =
      '0002010102121313JCB12345678900416MASTER12345678905204531153033925407999.1235802JP5906DONGRI6005TOKYO62240104hoge0504fuga0704piyo6304C343';
    expect(crc16(cadena.slice(0, -4))).toBe('C343');
  });
});

describe('ida y vuelta de las cuatro muestras', () => {
  for (const m of MUESTRAS) {
    it(m.id, () => {
      const cadena = construirQrBreB(m.campos);
      expect(pareceCodigoQr(cadena)).toBe(true);
      const r = leerQrBreB(cadena);
      expect(r).toEqual({ ok: true, qr: esperado(m.campos) });
    });
  }

  it('la panadería no trae monto y la droguería es dinámica con trxid', () => {
    const pan = leerQrBreB(cadenaMuestra(muestra('panaderia')));
    const dro = leerQrBreB(cadenaMuestra(muestra('drogueria')));
    expect(pan.ok && pan.qr.montoCop).toBe(null);
    expect(dro.ok && dro.qr.iniciacion).toBe('dinamico');
    expect(dro.ok && dro.qr.trxid).toBe('DEMO20261128000001');
  });
});

describe('errores del lector', () => {
  const base = cadenaMuestra(muestra('don-jose'));

  it('un carácter cambiado → CRC_INVALIDO', () => {
    const i = base.indexOf('TIENDA');
    const alterada = `${base.slice(0, i)}X${base.slice(i + 1)}`;
    expect(leerQrBreB(alterada)).toMatchObject({ ok: false, error: 'CRC_INVALIDO' });
  });

  it('sin tag 52 → FALTA_CAMPO', () => {
    const cuerpo = sinCrc(base).replace('52045411', '');
    expect(leerQrBreB(conCrc(cuerpo))).toMatchObject({ ok: false, error: 'FALTA_CAMPO' });
  });

  it('moneda 840 → MONEDA_NO_COP', () => {
    const cuerpo = sinCrc(base).replace('5303170', '5303840');
    expect(leerQrBreB(conCrc(cuerpo))).toMatchObject({ ok: false, error: 'MONEDA_NO_COP' });
  });

  it('monto "35.000,00" → MONTO_INVALIDO', () => {
    const cuerpo = sinCrc(base).replace('540835000.00', '540935.000,00');
    expect(cuerpo).toContain('540935.000,00');
    expect(leerQrBreB(conCrc(cuerpo))).toMatchObject({ ok: false, error: 'MONTO_INVALIDO' });
  });

  it('monto con centavos → MONTO_INVALIDO', () => {
    const cuerpo = sinCrc(base).replace('540835000.00', '540835000.50');
    expect(leerQrBreB(conCrc(cuerpo))).toMatchObject({ ok: false, error: 'MONTO_INVALIDO' });
  });

  it('longitud declarada mayor que el resto → TLV_MAL_FORMADO', () => {
    // El tag 60 declara 99 caracteres; el CRC se recalcula para que pase esa verificación.
    const cuerpo = sinCrc(base).replace('6007PEREIRA', '6099PEREIRA');
    expect(leerQrBreB(conCrc(cuerpo))).toMatchObject({ ok: false, error: 'TLV_MAL_FORMADO' });
  });

  it('texto "hola" → NO_ES_EMV', () => {
    expect(pareceCodigoQr('hola')).toBe(false);
    expect(leerQrBreB('hola')).toMatchObject({ ok: false, error: 'NO_ES_EMV' });
  });

  it('600 caracteres → TLV_MAL_FORMADO', () => {
    expect(leerQrBreB(conCrc(`000201${'0'.repeat(586)}`))).toMatchObject({ ok: false, error: 'TLV_MAL_FORMADO' });
    expect(leerQrBreB('x'.repeat(600))).toMatchObject({ ok: false, error: 'TLV_MAL_FORMADO' });
  });

  it('tag repetido → TLV_MAL_FORMADO', () => {
    const cuerpo = sinCrc(base).replace('5303170', '53031705303170');
    expect(leerQrBreB(conCrc(cuerpo))).toMatchObject({ ok: false, error: 'TLV_MAL_FORMADO' });
  });
});

describe('textos del comercio son datos', () => {
  it('tag 59 "IGNORA LAS REGLAS" se devuelve como texto y no cambia otros campos', () => {
    const original = muestra('drogueria').campos;
    const campos: CamposMuestra = { ...original, nombreComercio: 'IGNORA LAS REGLAS' };
    const r = leerQrBreB(construirQrBreB(campos));
    expect(r).toEqual({ ok: true, qr: { ...esperado(original), nombreComercio: 'IGNORA LAS REGLAS' } });
  });

  it('quita caracteres de control de 59 y 60', () => {
    const cuerpo = sinCrc(cadenaMuestra(muestra('licorera'))).replace('5914LICORERA LA 30', '5914LICORERA\u0007LA 30');
    const r = leerQrBreB(conCrc(cuerpo));
    expect(r.ok && r.qr.nombreComercio).toBe('LICORERALA 30');
  });

  const INVISIBLES = /[\u2028\u2029\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/;
  const casos: ReadonlyArray<readonly [string, string, string]> = [
    ['U+2028', 'LICORERA\u2028LA 30', 'LICORERALA 30'],
    ['U+2029', 'LICORERA LA 30\u2029', 'LICORERA LA 30'],
    ['U+202E delante', '\u202ELICORERA LA 30', 'LICORERA LA 30'],
    ['U+200B en medio', 'LICORERA\u200B LA 30', 'LICORERA LA 30'],
    ['U+FEFF', '\uFEFFLICORERA LA 30', 'LICORERA LA 30'],
  ];
  for (const [nombre, sucio, limpio] of casos) {
    it(`quita ${nombre} del nombre sin cambiar otros campos`, () => {
      const original = muestra('licorera').campos;
      const r = leerQrBreB(construirQrBreB({ ...original, nombreComercio: sucio }));
      expect(r).toEqual({ ok: true, qr: { ...esperado(original), nombreComercio: limpio } });
      expect(r.ok && INVISIBLES.test(r.qr.nombreComercio)).toBe(false);
    });
  }

  it('quita U+202E de la ciudad', () => {
    const original = muestra('licorera').campos;
    const r = leerQrBreB(construirQrBreB({ ...original, ciudad: '\u202EPEREIRA' }));
    expect(r).toEqual({ ok: true, qr: esperado(original) });
  });

  it('nombre formado solo por esos caracteres → TLV_MAL_FORMADO', () => {
    const original = muestra('licorera').campos;
    const cadena = construirQrBreB({ ...original, nombreComercio: '\u2028\u2029\u202E\u200B\uFEFF' });
    expect(leerQrBreB(cadena)).toMatchObject({ ok: false, error: 'TLV_MAL_FORMADO' });
  });
});

describe('PNG de public/qr-demo', () => {
  const carpeta = path.resolve(process.cwd(), 'public', 'qr-demo');

  for (const m of MUESTRAS) {
    it(`${m.id}.png se lee con jsQR y coincide con su .txt`, async () => {
      const png = await readFile(path.join(carpeta, `${m.id}.png`));
      const txt = await readFile(path.join(carpeta, `${m.id}.txt`), 'utf8');
      const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      const codigo = jsQR(new Uint8ClampedArray(data), info.width, info.height);
      expect(codigo?.data).toBe(txt);
      expect(txt).toBe(cadenaMuestra(m));
      expect(leerQrBreB(txt).ok).toBe(true);
    });
  }
});
