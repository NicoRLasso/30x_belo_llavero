import { describe, expect, it } from 'vitest';
import { leerMontoEscrito, MIN_MONTO_ESCRITO_COP, type MotivoMontoEscrito } from './monto-escrito';
import { MAX_MONTO_TRANSACCION_COP } from './reglas';

describe('leerMontoEscrito: formas que se entienden', () => {
  it.each<[string, number]>([
    ['18500', 18_500],
    ['18.500', 18_500],
    ['$18.500', 18_500],
    ['$ 18.500', 18_500],
    ['18.500 pesos', 18_500],
    ['18500 pesos', 18_500],
    ['18,500', 18_500],
    ['COP 18.500', 18_500],
    ['18.500,00', 18_500],
    ['son 18500 mijo', 18_500],
    ['como 18.500', 18_500],
    ['son 18.500.', 18_500],
    ['18 mil', 18_000],
    ['18mil', 18_000],
    ['18 MIL pesos', 18_000],
    ['18k', 18_000],
    ['18 K', 18_000],
    ['18 lucas', 18_000],
    ['18 mil 500', 18_500],
    ['1.250.000', 1_250_000],
    ['1,250,000', 1_250_000],
    ['1 millón', 1_000_000],
    ['1 millon', 1_000_000],
    ['  $18.500  ', 18_500],
    ['018500', 18_500],
    ['18500 por favor', 18_500],
    ['hola, son 18500 pesos, gracias', 18_500],
    ['el valor es 18500', 18_500],
    ['cuesta 18.500', 18_500],
    ['18 mil porfa', 18_000],
    ['son 18500 mija', 18_500],
    ['18500 pesos colombianos', 18_500],
    ['18.500,00', 18_500],
    ['18,500.00', 18_500],
    ['18500.00', 18_500],
  ])('%j -> %i', (texto, esperado) => {
    expect(leerMontoEscrito(texto)).toEqual({ tipo: 'ok', cop: esperado });
  });
});

describe('leerMontoEscrito: se pide de nuevo, nunca se adivina', () => {
  it.each<[string, MotivoMontoEscrito]>([
    ['18,5', 'decimales'],
    ['18,50', 'decimales'],
    ['18.5', 'decimales'],
    ['18.5 mil', 'decimales'],
    ['18.500 mil', 'decimales'],
    ['18.500 k', 'decimales'],
    ['1.250,000', 'decimales'],
    ['18 o 20 mil', 'varios_numeros'],
    ['18500 y 2000', 'varios_numeros'],
    ['18500 x 3', 'varios_numeros'],
    ['18 mil 50', 'varios_numeros'],
    ['18 mil 5000', 'varios_numeros'],
    ['300 123 4567', 'varios_numeros'],
    ['dieciocho mil', 'en_palabras'],
    ['18 mil mil', 'en_palabras'],
    ['18500 por tres', 'en_palabras'],
    ['18 dólares', 'otra_moneda'],
    ['usd 20', 'otra_moneda'],
    ['18 euros', 'otra_moneda'],
    ['18', 'bajo_minimo'],
    ['500', 'bajo_minimo'],
    ['0', 'bajo_minimo'],
    ['999', 'bajo_minimo'],
    ['-18500', 'sin_numero'],
    ['hola', 'sin_numero'],
    ['', 'sin_numero'],
    ['3001234567', 'muy_alto'],
    ['12.110.001', 'muy_alto'],
    ['99999999999999999999', 'muy_alto'],
    ['13 millones', 'muy_alto'],
    // El texto que cambia lo que se quiso decir: nunca se lee como 18.000 / 18.500.
    ['el doble de 9000', 'texto_extra'],
    ['la mitad de 18 mil', 'texto_extra'],
    ['no son 18 mil', 'texto_extra'],
    ['menos de 18 mil', 'texto_extra'],
    ['más de 18 mil', 'texto_extra'],
    ['casi 18 mil', 'texto_extra'],
    ['hasta 18 mil', 'texto_extra'],
    ['no pago 18500', 'texto_extra'],
    ['18 mil y pico', 'texto_extra'],
    ['18 mil aprox', 'texto_extra'],
    ['18 mil más o menos', 'texto_extra'],
    ['18 mil de iva', 'texto_extra'],
    ['18500 cada uno', 'texto_extra'],
    ['18500 por persona', 'texto_extra'],
    ['18500 %', 'texto_extra'],
    ['18500-', 'texto_extra'],
    ['+18500', 'texto_extra'],
    ['18500a', 'texto_extra'],
    ['a18500', 'texto_extra'],
    ['18.500.00', 'decimales'],
    ['1.250,00', 'decimales'],
    // Otra moneda.
    ['18500 eur', 'otra_moneda'],
    ['18500 MXN', 'otra_moneda'],
    ['18500 dlls', 'otra_moneda'],
    ['18500 pesos mexicanos', 'otra_moneda'],
    ['18500 pesos argentinos', 'otra_moneda'],
  ])('%j -> %s', (texto, motivo) => {
    expect(leerMontoEscrito(texto)).toEqual({ tipo: 'pedir_de_nuevo', motivo });
  });

  it('el mínimo y el máximo exactos pasan', () => {
    expect(leerMontoEscrito(String(MIN_MONTO_ESCRITO_COP))).toEqual({ tipo: 'ok', cop: 1_000 });
    expect(leerMontoEscrito(String(MAX_MONTO_TRANSACCION_COP))).toEqual({ tipo: 'ok', cop: 12_110_000 });
  });

  it('ningún caso rechazado trae valor', () => {
    const r = leerMontoEscrito('18,5');
    expect(r).not.toHaveProperty('cop');
  });
});

describe('leerMontoEscrito: largo máximo de 100 caracteres, sin truncar', () => {
  it('130 caracteres con una cifra distinta al final: se pide de nuevo, no se lee 18.000', () => {
    const largo = `18 mil ${'es '.repeat(40)}500`;
    expect(largo.length).toBeGreaterThan(100);
    expect(leerMontoEscrito(largo)).toEqual({ tipo: 'pedir_de_nuevo', motivo: 'texto_extra' });
  });

  it('exactamente 100 caracteres se analiza; 101 se pide de nuevo', () => {
    const t100 = `18 mil ${' es'.repeat(31)}`;
    expect(t100).toHaveLength(100);
    expect(leerMontoEscrito(t100)).toEqual({ tipo: 'ok', cop: 18_000 });
    const t101 = `18 mil  ${' es'.repeat(31)}`;
    expect(t101).toHaveLength(101);
    expect(leerMontoEscrito(t101)).toEqual({ tipo: 'pedir_de_nuevo', motivo: 'texto_extra' });
  });

  it('los espacios de los extremos no cuentan para el largo', () => {
    expect(leerMontoEscrito(`${' '.repeat(50)}18 mil${' '.repeat(50)}`)).toEqual({ tipo: 'ok', cop: 18_000 });
  });
});

describe('leerMontoEscrito: propiedad', () => {
  it('2.000 enteros al azar entre mínimo y máximo se leen igual de tres formas', () => {
    // Generador determinista (mulberry32) para que un fallo se pueda repetir.
    let semilla = 20261128;
    const azar = () => {
      semilla = (semilla + 0x6d2b79f5) | 0;
      let t = Math.imul(semilla ^ (semilla >>> 15), 1 | semilla);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    for (let i = 0; i < 2000; i++) {
      const n = MIN_MONTO_ESCRITO_COP + Math.floor(azar() * (MAX_MONTO_TRANSACCION_COP - MIN_MONTO_ESCRITO_COP + 1));
      const conPuntos = String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
      const ok = { tipo: 'ok', cop: n };
      expect(leerMontoEscrito(String(n))).toEqual(ok);
      expect(leerMontoEscrito(conPuntos)).toEqual(ok);
      expect(leerMontoEscrito(`$${conPuntos}`)).toEqual(ok);
    }
  });
});
