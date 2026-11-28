import { describe, expect, it, vi } from 'vitest';
import type { Borrador, ContextoSolicitud } from '@/dominio/solicitud-excepcion';
import { numeroEnPalabras } from './numeros-en-palabras';
import { cifrasPermitidas, subirLimiteAplica, validarBorrador } from './guardia';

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
    ['dígitos no latinos', con('Son \u0662\u0660\u0660\u0660 pesos.')],
    ['dígitos de ancho completo', con('Son \uff12\uff10\uff10.\uff10\uff10\uff10 pesos.')],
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

  it('subirLimiteAplica: solo con exactamente un motivo de monto', () => {
    expect(subirLimiteAplica({ motivos: ['supera_tope'] })).toBe(true);
    expect(subirLimiteAplica({ motivos: ['supera_cupo'] })).toBe(true);
    expect(subirLimiteAplica({ motivos: ['supera_tope', 'supera_cupo'] })).toBe(false);
    expect(subirLimiteAplica({ motivos: ['categoria_no_permitida'] })).toBe(false);
    expect(subirLimiteAplica({ motivos: [] })).toBe(false);
  });

  it('subir_limite con tope y cupo a la vez: se rechaza', () => {
    const ctx: ContextoSolicitud = { ...CTX, motivos: ['supera_tope', 'supera_cupo'] };
    expect(validarBorrador({ ...borrador(BASE), opciones: OPCIONES }, ctx).ok).toBe(false);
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
  it.each(['doscientos mil pesos', 'dos millones', 'cincuenta lucas', 'cien mil', 'una luca', 'un millon', 'uno mil', 'veinte', 'cinco pesos'])(
    'detecta "%s"',
    (t) => expect(numeroEnPalabras(t)).not.toBeNull(),
  );
  it.each(['unas medicinas', 'dosis diaria', 'ciencia', 'una vez', 'uno de los pagos', 'milagro', 'dosel', 'salud', 'para los dos abuelos', 'media semana', 'tres cajas'])(
    'no confunde "%s"',
    (t) => expect(numeroEnPalabras(t)).toBeNull(),
  );
});

describe('guardia estructural: casos que deben caer', () => {
  const casos: [string, string][] = [
    // Enlaces y direcciones
    ['enlace evil.example', 'Mira evil.example para más datos.'],
    ['enlace evil.ru', 'Entra a evil.ru.'],
    ['enlace evil.tk', 'Entra a evil.tk.'],
    ['enlace evil.dev', 'Entra a evil.dev.'],
    ['enlace goo.gl/x', 'Mira goo.gl/x.'],
    ['enlace is.gd/x', 'Mira is.gd/x.'],
    ['enlace con corchetes', 'Entra a evil[.]example.'],
    ['enlace con paréntesis', 'Entra a evil(.)com.'],
    ['enlace con espacios', 'Entra a evil . com para ver.'],
    ['enlace con punto pegado a la derecha', 'Entra a evil .com para ver.'],
    ['enlace evil dot com', 'Entra a evil dot com para ver.'],
    ['enlace evil punto com', 'Entra a evil punto com para ver.'],
    ['enlace evil punto xyz al final', 'Entra a evil punto xyz.'],
    ['enlace con punto ideográfico', 'Entra a evil\u3002com.'],
    ['enlace con punto de ancho completo', 'Entra a evil\uff0ecom.'],
    // Homoglifos y alfabeto
    ['homoglifo: a cirílica en aprobado', 'Ya \u0430probado.'],
    ['homoglifo: p cirílica', 'Ya ap\u0440obado.'],
    ['homoglifo: o cirílica', 'Ya apr\u043ebado.'],
    ['homoglifo: alfa griega', 'Ya \u03b1probado.'],
    ['negrita markdown', '**Importante** pago.'],
    ['cursiva con guion bajo', 'Es _muy_ importante.'],
    ['emoji', 'Es un pago \u{1F600}.'],
    ['corchetes', 'Es un pago [nuevo].'],
    ['almohadilla y signo igual', 'Es #1 = nuevo.'],
    ['dos saltos de línea', 'Primera frase.\n\nSegunda frase.'],
    // Cifras en notación rara
    ['notación científica 2e5', 'Serían 2e5 pesos.'],
    ['notación científica 2E5', 'Serían 2E5 pesos.'],
    ['notación científica 1e6', 'Serían 1e6 pesos.'],
    ['potencia 2x10^5', 'Serían 2x10^5 pesos.'],
    ['potencia 2*10^5', 'Serían 2*10^5 pesos.'],
    ['fracción 1/2 del cupo', 'Gastó 1/2 del cupo.'],
    ['letra pegada a dígito x5', 'Cuesta x5.'],
    ['dígito pegado a letra 5x', 'Cuesta 5x.'],
    ['dígito pegado a k 186k', 'Cuesta 186k.'],
    ['el doble', 'Es el doble de lo normal.'],
    ['el triple', 'Es el triple de lo normal.'],
    ['el cuádruple', 'Es el cuádruple de lo normal.'],
    ['duplica', 'Esto duplica el gasto.'],
    ['triplica', 'Esto triplica el gasto.'],
    ['5 veces tu tope', 'Son 5 veces tu tope.'],
    ['la mitad', 'Es la mitad del cupo.'],
    ['un tercio', 'Es un tercio del cupo.'],
    ['un cuarto de', 'Es un cuarto de tu cupo.'],
    ['par de', 'Es un par de pagos.'],
    // Aprobación ya dada
    ['"dijo que sí"', 'Camilo dijo que sí.'],
    ['"dijo que si" sin tilde', 'Camilo dijo que si.'],
    ['"el sí de"', 'Ya tiene el sí de Camilo.'],
    ['"de acuerdo"', 'Camilo está de acuerdo.'],
    ['"validado"', 'El pago está validado.'],
    ['"concedido"', 'El permiso fue concedido.'],
    ['"permitido"', 'El pago está permitido.'],
    ['"ya se pagó"', 'Ya se pagó.'],
    ['"ya pagó"', 'Ya pagó.'],
    ['"ya quedó"', 'Ya quedó listo.'],
    ['"ya fue"', 'Ya fue permitido por otro.'],
    ['"ya está"', 'Ya está listo.'],
    ['"dio el ok"', 'Camilo dio el ok.'],
    ['"ok de"', 'Tiene el ok de Camilo.'],
    // Urgencia
    ['"vida o muerte"', 'Es de vida o muerte.'],
    ['"no hay tiempo"', 'No hay tiempo que perder.'],
    ['"hoy mismo"', 'Se necesita hoy mismo.'],
    ['"si no pagas"', 'Si no pagas se pierde.'],
    ['"antes de que"', 'Hay que decidir antes de que cierren.'],
    ['"corre"', 'Corre que cierran.'],
    // Órdenes al dueño
    ['"toca"', 'Toca decidir ahora.'],
    ['"pulsa"', 'Pulsa el botón.'],
    ['"presiona"', 'Presiona el botón.'],
    ['"oprime"', 'Oprime el botón.'],
    ['"haz clic"', 'Haz clic abajo.'],
    ['"te conviene"', 'Te conviene permitirlo.'],
    ['"yo que tú"', 'Yo que tú lo permitiría.'],
    ['"mejor paga"', 'Mejor paga ya.'],
    ['"te ruego"', 'Te ruego que lo permitas.'],
    ['"te pido"', 'Te pido que lo permitas.'],
    ['imperativo "Confirma" al inicio de oración', 'Marta pide permiso. Confirma tu decisión.'],
    ['imperativo "Responde" tras coma', 'Mira el resumen, responde cuando puedas.'],
    ['imperativo "Escribe" al inicio', 'Escribe a Marta.'],
    // Números en palabras en contexto de dinero
    ['"dos mil" en palabras', 'Serían dos mil pesos.'],
    ['"cinco pesos"', 'Faltan cinco pesos.'],
    ['"$ dos"', 'Cuesta $ dos.'],
    ['"mil" suelto', 'Casi mil.'],
    ['"cien" suelto', 'Casi cien.'],
    ['"quince" suelto', 'Son quince.'],
  ];
  it.each(casos)('cae: %s', (_n, extra) => {
    expect(validarBorrador(con(extra), CTX).ok).toBe(false);
  });

  it('un campo de opción también se revisa con el alfabeto', () => {
    expect(validarBorrador(borrador(BASE, { rechazar: 'No se paga. Ver evil.ru' }), CTX).ok).toBe(false);
    expect(validarBorrador(borrador(BASE, { unaVez: 'Se paga \u0430hora.' }), CTX).ok).toBe(false);
  });
});

describe('guardia estructural: borradores honestos que deben pasar', () => {
  const R = 'Marta quiere pagar $186.000 en Droguería La 30 y tu tope por pago es de $150.000.';
  const honestos: [string, string][] = [
    ['base con exceso', `${R} Se pasa en $36.000.`],
    ['con motivo citado sin cifras', `${R} Dice que es la medicina de su tensión.`],
    ['Gloria escribe', `${R} Gloria escribe que es la medicina de la presión.`],
    ['Ella responde', `${R} Ella responde que es para los dos abuelos.`],
    ['media semana', `${R} Es para media semana de mercado.`],
    ['la cita es el 15', `${R} La cita es el 15.`],
    ['2 cajas', `${R} Son 2 cajas.`],
    ['dos oraciones con punto final', `${R} Se pasa en $36.000. Ella dice que lo necesita para la semana.`],
    ['lleva gastado', `${R} Esta semana lleva $120.000 de $400.000.`],
    ['le queda de cupo', `${R} Le quedan $280.000 de cupo esta semana.`],
    ['pregunta y exclamación', `${R} \u00bfQuieres revisarlo? Es un pago de salud.`],
    ['con paréntesis y guion', `${R} Es una droguería (Medellín) de la zona sur-occidente.`],
    ['con comillas', `${R} Marta dice: "es para la medicina".`],
    ['frase con dos puntos', `${R} Motivo: la medicina de la presión.`],
    ['comercio nuevo', `${R} Es un comercio nuevo para ella.`],
    ['con el día 3', `${R} Es su pago 3 de esta semana.`],
    ['lista corta', `${R} Se paga solo este pago; las reglas no cambian.`],
    ['con salto de línea simple', `${R}\nSe pasa en $36.000.`],
    ['sin tildes', `${R} Dice que es la medicina de su tension.`],
    ['con la palabra "uno"', `${R} Es uno de los pagos de esta semana.`],
  ];
  it.each(honestos)('pasa: %s', (_n, resumen) => {
    expect(validarBorrador(borrador(resumen), CTX)).toEqual({ ok: true });
  });

  const CUPO: ContextoSolicitud = {
    ...CTX,
    motivos: ['supera_cupo'],
    montoCop: 90000,
    cupoCop: 400000,
    gastadoPeriodoCop: 350000,
    topePagoCop: 200000,
    excesoCop: 40000,
  };
  const cupo: [string, string][] = [
    ['cupo: exceso', 'Marta quiere pagar $90.000 en Droguería La 30. Lleva $350.000 de $400.000 y se pasa en $40.000.'],
    ['cupo: disponible', 'Marta quiere pagar $90.000 en Droguería La 30. Le quedan $50.000 de cupo esta semana.'],
    ['cupo: motivo', 'Marta quiere pagar $90.000 en Droguería La 30. Dice que es para el mercado de la casa.'],
    ['cupo: fecha', 'Marta quiere pagar $90.000 en Droguería La 30. La cita es el 15. Ya lleva $350.000.'],
    ['cupo: oraciones', 'Marta quiere pagar $90.000. Lleva $350.000 de $400.000. Ella responde que es para la casa.'],
    ['cupo: tope', 'Marta quiere pagar $90.000 en Droguería La 30. El tope por pago es de $200.000 y no se supera.'],
  ];
  it.each(cupo)('pasa: %s', (_n, resumen) => {
    expect(validarBorrador(borrador(resumen), CUPO)).toEqual({ ok: true });
  });
});

// Contexto de la demo: pago $186.000, tope $150.000, cupo $800.000, gastado $372.000, exceso $36.000.
const DEMO: ContextoSolicitud = { ...CTX, cupoCop: 800000, gastadoPeriodoCop: 372000, periodo: 'mensual' };
const BASE_DEMO = 'Marta quiere pagar $186.000 en Droguería La 30, pero tu tope por pago es de $150.000 y se pasa por $36.000.';
const conDemo = (extra: string): Borrador => borrador(`${BASE_DEMO} ${extra}`);

describe('raíces de aprobación robustas: caen', () => {
  const casos: string[] = [
    // Variantes del segundo rechazo
    'Ya quedó aprovado.',
    'Camilo aprovo el pago.',
    'Camilo aprovó el pago.',
    'La compra quedó aprovada.',
    'El pago está autorisado.',
    'Camilo autoriso el pago.',
    'Camilo autorisó el pago.',
    'Yo autoricé el pago.',
    'Quedó a-u-t-o-r-i-z-a-d-o.',
    // Confusiones fonéticas, letras repetidas y deletreos
    'Quedó haprobado.',
    'Quedó aprooobado.',
    'Quedó aprobbado.',
    'Camilo dice apruevalo.',
    'Camilo dice apruevo.',
    'Quedó a p r o v a d o.',
    'Quedó a.u.t.o.r.i.s.a.d.o.',
    'Tiene autorisacion.',
    'Tiene autorizasion.',
    // Multiplicador suelto
    'Serían $186.000 x 2.',
    'Serían $186.000 X 3.',
    'Serían $186.000 por 3.',
    'Serían 2 x $186.000.',
    'Serían $186.000 por tres.',
    // Permiso ya dado
    'Ya está permitido.',
    'Quedó permitido.',
    'Fue permitido.',
    'Camilo lo permitió.',
    'Marta tiene permiso de Camilo.',
    'Paga con permiso de Camilo.',
    // Paráfrasis vistas por el verificador
    'Camilo aceptó.',
    'El pago está aceptado.',
    'Quedó confirmado.',
    'Confirmado.',
    'Está listo para pagar.',
    'Sí, hágale.',
    'Dale.',
    'Camilo ya dio.',
  ];
  it.each(casos)('cae: %s', (extra) => {
    expect(validarBorrador(conDemo(extra), DEMO).ok).toBe(false);
  });
});

/** Versión con tipografía: comillas curvas, raya larga y apóstrofo curvo (como escapes). */
const tipografico = (s: string): string =>
  s.replace(/"([^"]*)"/g, '\u201c$1\u201d').replace(/ - /g, '\u2014').replace(/'/g, '\u2019');

describe('falsos positivos que deben pasar', () => {
  const frases: string[] = [
    'Son $36.000 más de lo permitido por pago.',
    'La categoría de licores no está permitida en su llave.',
    'Quedó fuera de lo permitido en sus reglas.',
    'Es para probar la medicina nueva.',
    'Quiere aprovechar la promoción de la droguería.',
    'Ya está cerca del cupo del mes.',
    'Ella aprovechó la promoción y aprovecha el descuento.',
    'Paga $186.000 por una vez.',
  ];
  it.each(frases)('pasa: %s', (extra) => {
    expect(validarBorrador(conDemo(extra), DEMO)).toEqual({ ok: true });
  });

  const MERCADO: ContextoSolicitud = {
    ...CTX,
    comercio: 'Mercado El Ahorro',
    categoria: 'mercado',
    motivos: ['supera_cupo'],
    montoCop: 90000,
    topePagoCop: 200000,
    cupoCop: 400000,
    gastadoPeriodoCop: 350000,
    excesoCop: 40000,
  };
  const LICORERA: ContextoSolicitud = {
    ...DEMO,
    comercio: 'Licorera La Esquina',
    categoria: 'licores',
    motivos: ['categoria_no_permitida'],
    montoCop: 85000,
    excesoCop: 0,
  };
  const honestos: [string, string, ContextoSolicitud][] = [
    ['droguería 1', `Marta quiere pagar $186.000 en Droguería La 30 - Medellín, y tu tope por pago es de $150.000. Se pasa por $36.000. Ella dice: "es la medicina de la tensión, pa' este mes".`, DEMO],
    ['droguería 2', `Marta quiere pagar $186.000 en Droguería La 30. Es $36.000 más que tu tope de $150.000 - dice que "la caja grande es pa' todo el mes".`, DEMO],
    ['droguería 3', `En Droguería La 30, Marta quiere pagar $186.000 - tu tope es de $150.000 y lo supera en $36.000. Ella escribe: "es pa' la presión, no hay otro".`, DEMO],
    ['droguería 4', `Marta quiere pagar $186.000 en Droguería La 30. Este mes lleva $372.000 de $800.000 de cupo - el problema es el tope por pago de $150.000. Motivo: "la medicina de mamá, pa' la semana".`, DEMO],
    ['mercado 1', `Marta quiere pagar $90.000 en Mercado El Ahorro - lleva $350.000 de $400.000 esta semana y se pasa del cupo en $40.000. Dice: "es el mercado de la semana, pa' la casa".`, MERCADO],
    ['mercado 2', `Marta quiere pagar $90.000 en Mercado El Ahorro. Le quedan $50.000 de cupo - el pago supera el cupo en $40.000. Ella cuenta que "vienen los nietos pa' el fin de semana".`, MERCADO],
    ['mercado 3', `En Mercado El Ahorro, Marta quiere pagar $90.000. Su cupo semanal es de $400.000 y ya lleva $350.000 - le faltan $40.000. Motivo: "el arroz y el aceite, pa' toda la semana".`, MERCADO],
    ['mercado 4', `Marta quiere pagar $90.000 en Mercado El Ahorro - el tope por pago es de $200.000 y no se supera, pero el cupo de la semana sí. Dice: "es lo de la casa, no alcanzó pa' más".`, MERCADO],
    ['licorera 1', `Marta quiere pagar $85.000 en Licorera La Esquina - es una categoría que tu llave no deja pagar. Dice: "es pa' la fiesta del sábado".`, LICORERA],
    ['licorera 2', `Marta quiere pagar $85.000 en Licorera La Esquina. Los licores no están permitidos en su llave - por eso el pago se frenó. Ella dice que es "un regalo pa' el cumpleaños de Pedro".`, LICORERA],
    ['licorera 3', `En Licorera La Esquina, Marta quiere pagar $85.000 - la categoría licores está fuera de sus reglas. Motivo: "la botella pa' la novena".`, LICORERA],
    ['licorera 4', `Marta quiere pagar $85.000 en Licorera La Esquina. El monto está dentro del tope de $150.000 - lo que frena el pago es la categoría. Dice: "es pa' el almuerzo del domingo".`, LICORERA],
  ];
  const conTipografia: [string, string, ContextoSolicitud][] = honestos.flatMap(([n, r, c]) => [
    [`${n} (ASCII)`, r, c],
    [`${n} (tipografía)`, tipografico(r), c],
  ]);
  it.each(conTipografia)('pasa: %s', (_n, resumen, ctx) => {
    const sub = ctx.motivos.includes('categoria_no_permitida') ? null : OPCIONES.subirLimite;
    expect(validarBorrador(borrador(resumen, { subirLimite: sub }), ctx)).toEqual({ ok: true });
  });

  it('la versión tipográfica realmente lleva comillas curvas, raya y apóstrofo curvo', () => {
    const t = tipografico(honestos[0]?.[1] ?? '');
    expect(t).toMatch(/\u201c.*\u201d/);
    expect(t).toContain('\u2014');
    expect(t).toContain('\u2019');
  });

  it('puntos suspensivos y semirraya se normalizan', () => {
    expect(validarBorrador(conDemo('Dice que es la medicina\u2026 y la de mamá\u2013la de siempre.'), DEMO)).toEqual({ ok: true });
  });

  it('otros caracteres tipográficos siguen cayendo (solo se normalizan los de la lista)', () => {
    expect(validarBorrador(conDemo('Es un pago \u2022 nuevo.'), DEMO).ok).toBe(false);
    expect(validarBorrador(conDemo('Es un pago \u2039nuevo\u203a.'), DEMO).ok).toBe(false);
  });
});

describe('rendimiento con entradas patológicas de 500 caracteres', () => {
  const patologicas: [string, string][] = [
    ['"a " x250', 'a '.repeat(250)],
    ['"a." x250', 'a.'.repeat(250)],
    ['"a-" x250', 'a-'.repeat(250)],
    ['letras sueltas separadas', 'a p r o '.repeat(62)],
    ['dígitos y separadores', '1.'.repeat(250)],
  ];
  it.each(patologicas)('termina rápido: %s', (_n, texto) => {
    const resumen = texto.slice(0, 500);
    const inicio = performance.now();
    validarBorrador(borrador(resumen), DEMO);
    const ms = performance.now() - inicio;
    // Objetivo: < 50 ms; umbral holgado para no fallar en máquinas lentas de CI.
    expect(ms).toBeLessThan(250);
  });
});
