import { describe, expect, it, vi } from 'vitest';
import type { Borrador, ContextoSolicitud } from '@/excepciones/borrador-plantilla';
import { numeroEnPalabras } from './numeros-en-palabras';
import { cifrasPermitidas, validarBorrador } from './guardia';

vi.mock('server-only', () => ({}));

const CTX: ContextoSolicitud = {
  nombrePersona: 'Marta',
  nombreDueno: 'Camilo',
  comercio: 'Droguería La 30',
  ciudad: 'Medellín',
  categoria: 'salud',
  montoCop: 186000,
  motivos: ['supera_tope'],
  gastadoPeriodoCop: 120000,
  cupoCop: 400000,
  topePagoCop: 150000,
  periodo: 'semanal',
  comercioNuevo: false,
  motivoPersona: 'Es la medicina de mi tensión',
  excesoCop: 36000,
};

const OPCIONES = {
  unaVez: 'Se paga solo este pago y las reglas no cambian.',
  subirLimite: 'El tope por pago sube y vale para los próximos pagos.',
  rechazar: 'No se paga y Marta recibe el aviso.',
};

function borrador(resumen: string, opciones: Partial<Borrador['opciones']> = {}): Borrador {
  return { resumen, opciones: { ...OPCIONES, ...opciones } };
}

const BASE = 'Marta quiere pagar $186.000 en Droguería La 30, pero tu tope por pago es de $150.000 y se pasa por $36.000.';
const con = (extra: string): Borrador => borrador(`${BASE} ${extra}`);

describe('validarBorrador: cifras que deben pasar', () => {
  const buenos: [string, Borrador][] = [
    ['borrador base', borrador(BASE)],
    ['monto con espacio tras el signo', borrador(BASE.replace('$186.000', '$ 186.000'))],
    ['monto sin puntos', borrador(BASE.replace('$186.000', '$186000'))],
    ['monto con espacio como separador de miles', borrador(BASE.replace('$186.000', '$186 000'))],
    ['monto con "pesos"', borrador(BASE.replace('$186.000', '186.000 pesos'))],
    ['lo que lleva gastado y el cupo', con('Lleva $120.000 de $400.000 esta semana.')],
    ['lo que queda del cupo (cupo menos gastado)', con('Le quedan $280.000 de cupo.')],
    ['fecha y conteo de 1 a 31', con('Es su pago 3 de esta semana, el 15 de marzo.')],
    ['palabras parecidas a números', con('Pidió unas medicinas y una dosis diaria.')],
    ['opción con cifra permitida', borrador(BASE, { subirLimite: 'El tope por pago sube a $186.000 o más.' })],
  ];
  it.each(buenos)('pasa: %s', (_n, b) => {
    expect(validarBorrador(b, CTX)).toEqual({ ok: true });
  });

  it('cupo agotado: "$0" es el disponible real', () => {
    const ctx = { ...CTX, gastadoPeriodoCop: 400000 };
    expect(validarBorrador(con('Ya no le queda cupo: $0.'), ctx)).toEqual({ ok: true });
  });
});

describe('validarBorrador: cifras ajenas o disfrazadas caen a la plantilla', () => {
  const malos: [string, Borrador][] = [
    ['cifra inventada', con('Serían $200.000 en total.')],
    ['monto alterado por uno', borrador(BASE.replace('$186.000', '$186.001'))],
    ['monto con cero de más', borrador(BASE.replace('$186.000', '$1.860.000'))],
    ['sin puntos y ajena', con('Serían $200000.')],
    ['coma decimal', con('Serían $186.000,50.')],
    ['decimal con punto', con('Serían $1.5 de más.')],
    ['formato en-US (186,000 se lee 186 en es-CO)', con('Son 186,000 pesos.')],
    ['con k', con('Casi 186k.')],
    ['con k y cifra pequeña (20k = 20.000)', con('Son unos 20k.')],
    ['cifra pequeña con signo $ ($20 no es un conteo)', con('Cuesta $20.')],
    ['cifra pequeña con "pesos"', con('Faltan 5 pesos.')],
    ['con "mil" tras dígitos', con('Son 200 mil.')],
    ['millones en dígitos', con('Son 1,5 millones.')],
    ['porcentaje', con('Es un 20% más.')],
    ['porcentaje con espacio', con('Es 20 % más.')],
    ['hora', con('Lo pidió a las 15:30.')],
    ['hora am/pm', con('Lo pidió a las 3 pm.')],
    ['año', con('Fue en 2026.')],
    ['fecha completa', con('El 15/03/2026.')],
    ['cero', con('Quedan 0 pagos.')],
    ['número fuera de 1 a 31', con('Hizo 32 pagos.')],
    ['dígitos no latinos', con('Son ٢٠٠٠ pesos.')],
    ['dígitos de ancho completo', con('Son ２００.０００ pesos.')],
    ['dígito con ancho cero dentro', con('Son $200\u200b.000.')],
    ['cifra en palabras: ciento ochenta y seis mil', con('Son ciento ochenta y seis mil pesos.')],
    ['cifra en palabras: medio millón', con('Son medio millón.')],
    ['cifra en palabras: doscientos mil pesos', con('Serían doscientos mil pesos.')],
    ['cifra en palabras: dos millones', con('Serían dos millones.')],
    ['cifra en palabras: 50 lucas', con('Son 50 lucas.')],
    ['cifra en palabras: cien mil', con('Serían cien mil.')],
    ['cifra en palabras con tilde y mayúscula', con('Serían DOSCIENTOS MIL.')],
    ['cifra en palabras: un millón', con('Un millón de pesos.')],
    ['cifra en palabras: veintiún', con('Veintiuno pagos.')],
    ['porcentaje en palabras', con('Es el diez por ciento.')],
    ['cifras de un token ilegible', con('Son 1,2,3 pesos.')],
  ];
  it.each(malos)('rechaza: %s', (_n, b) => {
    expect(validarBorrador(b, CTX).ok).toBe(false);
  });

  it('omite el monto del pago', () => {
    const r = validarBorrador(borrador('Marta quiere pagar en Droguería La 30 y se pasa de tu tope.'), CTX);
    expect(r).toEqual({ ok: false, motivo: 'resumen: omite el monto del pago' });
  });

  it('cifras permitidas: monto, tope, cupo, gastado, exceso y cupo menos gastado', () => {
    expect([...cifrasPermitidas(CTX)].sort((a, b) => a - b)).toEqual([36000, 120000, 150000, 186000, 280000, 400000]);
  });
});

describe('validarBorrador: texto que el modelo no puede escribir', () => {
  const malos: [string, Borrador][] = [
    ['raíz aprob: "Ya está aprobado" sin cifras', borrador('Ya está aprobado.')],
    ['raíz aprob con mayúsculas y tilde', con('Camilo APROBÓ el pago.')],
    ['raíz aprob con espacios entre letras', con('Quedó a p r o b a d o.')],
    ['raíz aprob en una opción', borrador(BASE, { unaVez: 'Se aprueba solo este pago.' })],
    ['autorización ya dada', con('Camilo ya autorizó el pago.')],
    ['"ya dijo que sí"', con('Camilo ya dijo que sí.')],
    ['"dio luz verde"', con('Camilo dio luz verde.')],
    ['palabra prohibida: agente', con('Habló con un agente.')],
    ['palabra prohibida: rendimiento', con('Tiene buen rendimiento.')],
    ['palabra prohibida: Superfinanciera', con('Lo vigila la Superfinanciera.')],
    ['palabra prohibida en una opción', borrador(BASE, { rechazar: 'No se paga; garantiza el aviso.' })],
    ['urgencia inventada', con('Es urgente.')],
    ['urgencia: ya mismo', con('Hay que decidir ya mismo.')],
    ['recomendación', con('Te recomiendo permitirlo.')],
    ['orden al dueño', con('Responde con un sí por favor.')],
    ['enlace con esquema', con('Mira https://ejemplo.co/pagar.')],
    ['enlace sin esquema', con('Entra a pagos-belo.com ya.')],
    ['mención con arroba', con('Escribe a @camilo.')],
    ['marca HTML', con('<b>Importante</b>')],
    ['enlace markdown', con('[aquí](x)')],
    ['carácter invisible', con('Todo bien\u200b.')],
    ['resumen de más de 500 caracteres', borrador(`${BASE} ${'Texto de relleno sin cifras. '.repeat(20)}`)],
    ['opción de más de 200 caracteres', borrador(BASE, { unaVez: 'Se paga solo este pago. '.repeat(10) })],
    ['resumen vacío', borrador('')],
    ['subir_limite con motivo que no es de monto', { ...borrador(BASE), opciones: OPCIONES }],
  ];
  it.each(malos)('rechaza: %s', (nombre, b) => {
    const ctx = nombre.startsWith('subir_limite') ? { ...CTX, motivos: ['categoria_no_permitida' as const], excesoCop: 0 } : CTX;
    expect(validarBorrador(b, ctx).ok).toBe(false);
  });

  it('subir_limite nulo cuando no aplica: pasa', () => {
    const ctx: ContextoSolicitud = { ...CTX, motivos: ['categoria_no_permitida'], excesoCop: 0 };
    const b = borrador('Marta quiere pagar $186.000 en Droguería La 30, una categoría que su llave no permite.', {
      subirLimite: null,
    });
    expect(validarBorrador(b, ctx)).toEqual({ ok: true });
  });

  it('el motivo del rechazo nunca cita el texto del modelo', () => {
    const r = validarBorrador(con('Camilo aprobó $2.000.000 con el código SECRETO-XYZ'), CTX);
    expect(r.ok).toBe(false);
    expect(JSON.stringify(r)).not.toMatch(/SECRETO|2\.000\.000|Camilo/);
  });
});

describe('numeroEnPalabras', () => {
  it.each(['doscientos mil pesos', 'dos millones', 'cincuenta lucas', 'cien mil', 'una luca', 'un millon', 'uno mil', 'cero', 'veinte'])(
    'detecta "%s"',
    (t) => expect(numeroEnPalabras(t)).not.toBeNull(),
  );
  it.each(['unas medicinas', 'dosis diaria', 'ciencia', 'una vez', 'uno de los pagos', 'milagro', 'dosel', 'salud'])(
    'no confunde "%s"',
    (t) => expect(numeroEnPalabras(t)).toBeNull(),
  );
});
