/**
 * Flujo completo de S-117 con la base en memoria: `permiso:<id>` -> motivo ->
 * solicitud. Las funciones de datos se simulan con una tienda que respeta la
 * semántica de la base (comparar-y-cambiar del estado y unicidad por intento);
 * la conversación es la real, sobre una tabla falsa con vencimiento.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClienteAdmin } from '@/datos/admin';
import type { Llave } from '@/datos/llaves';
import type { Solicitud } from '@/datos/solicitudes';
import { buscarPalabrasProhibidas } from '@/dominio/palabras-prohibidas';
import type { EstadoLlave } from '@/dominio/tipos';
import type { ContextoBot, Conversacion, DepsBot } from '../contexto';

vi.mock('server-only', () => ({}));

const LLAVE_ID = '11111111-1111-4111-8111-111111111111';
const DUENO_ID = '22222222-2222-4222-8222-222222222222';
const INTENTO_ID = '33333333-3333-4333-8333-333333333333';
const CHAT = 777;
const AHORA0 = new Date('2026-11-28T12:00:00Z');

const tienda = vi.hoisted(() => ({
  intentos: new Map<string, Record<string, unknown>>(),
  solicitudes: [] as Record<string, unknown>[],
  llave: null as Record<string, unknown> | null,
  estado: null as Record<string, unknown> | null,
  conv: null as { estado: string; contexto: Record<string, unknown>; expira_en: string } | null,
  auditoria: [] as Record<string, unknown>[],
  llamadasPago: 0,
}));

vi.mock('@/datos/intentos', () => ({
  intentoPorId: vi.fn(async (_db: unknown, id: string, llaveId?: string) => {
    await Promise.resolve();
    const i = tienda.intentos.get(id);
    if (!i || (llaveId !== undefined && i.llave_id !== llaveId)) return null;
    return { ...i };
  }),
  actualizarIntento: vi.fn(
    async (_db: unknown, id: string, cambios: { estado?: string }, desde?: readonly string[]) => {
      await Promise.resolve();
      const i = tienda.intentos.get(id);
      if (!i) return null;
      if (desde && !desde.includes(i.estado as string)) return null;
      if (cambios.estado) i.estado = cambios.estado;
      return { ...i };
    },
  ),
  nombreDeDueno: vi.fn(async () => 'Camilo'),
}));

vi.mock('@/datos/solicitudes', () => ({
  solicitudPorIntento: vi.fn(async (_db: unknown, intentoId: string, llaveId: string) => {
    await Promise.resolve();
    const s = tienda.solicitudes.find((x) => x.intento_id === intentoId && x.llave_id === llaveId);
    return s ? { ...s } : null;
  }),
  insertarSolicitud: vi.fn(async (_db: unknown, n: Record<string, unknown>) => {
    await Promise.resolve();
    if (tienda.solicitudes.some((x) => x.intento_id === n.intentoId)) return 'duplicada';
    const fila = {
      id: `aaaaaaaa-aaaa-4aaa-8aaa-${String(tienda.solicitudes.length + 1).padStart(12, '0')}`,
      dueno_id: n.duenoId,
      llave_id: n.llaveId,
      intento_id: n.intentoId,
      motivos_bloqueo: n.motivos,
      motivo_persona: n.motivoPersona,
      borrador: n.borrador,
      borrador_origen: n.origen,
      estado: 'pendiente',
      resuelta_en: null,
      creado_en: AHORA0.toISOString(),
    };
    tienda.solicitudes.push(fila);
    return fila;
  }),
}));

vi.mock('@/datos/auditoria', () => ({
  registrar: vi.fn(async (e: Record<string, unknown>) => {
    tienda.auditoria.push(e);
    return true;
  }),
}));

vi.mock('@/datos/llaves', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/datos/llaves')>();
  return {
    ...real,
    llavePorChat: vi.fn(async () => tienda.llave),
    llavePorId: vi.fn(async () => tienda.llave),
    estadoDeLlave: vi.fn(async () => tienda.estado),
  };
});

const { manejarCallbackPermiso } = await import('./callback-permiso');
const { manejarMotivo } = await import('./motivo');
const { conversaciones } = await import('../conversacion');

const LLAVE: Llave = {
  id: LLAVE_ID,
  dueno_id: DUENO_ID,
  nombre: 'Gloria',
  relacion: 'madre',
  ciudad: 'Pereira',
  estado: 'activa',
  telegram_chat_id: CHAT,
  periodo: 'mensual',
  cupo_cop: 800_000,
  tope_pago_cop: 150_000,
  categorias: ['mercado', 'salud', 'servicios'],
  max_pagos_dia: 3,
  nota_estado: null,
  creado_en: '2026-11-01T00:00:00Z',
};

const ESTADO: EstadoLlave = { estado: 'activa', gastadoPeriodoCop: 407_000, pagosHoy: 0, comerciosPagados: [] };

function intentoBase(sobre: Partial<Record<string, unknown>> = {}): Record<string, unknown> {
  return {
    id: INTENTO_ID,
    dueno_id: DUENO_ID,
    llave_id: LLAVE_ID,
    qr: {},
    comercio_llave: '@drogueria',
    comercio_nombre: 'DROGUERIA SAN RAFAEL',
    comercio_ciudad: 'Pereira',
    mcc: '5912',
    categoria: 'salud',
    monto_cop: 186_000,
    qr_trxid: null,
    decision: { tipo: 'requiere_excepcion' },
    swap_id: null,
    estado: 'bloqueado',
    texto_persona: null,
    telegram_message_id: null,
    creado_en: AHORA0.toISOString(),
    ...sobre,
  };
}

let ahora = AHORA0;
const enviados: { texto: string; botones?: { texto: string; datos: string }[][] }[] = [];

function dbFalsa(): ClienteAdmin {
  return {
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: tienda.conv, error: null }) }),
      }),
      upsert: async (fila: { estado: string; contexto: Record<string, unknown>; expira_en: string }) => {
        tienda.conv = { estado: fila.estado, contexto: fila.contexto, expira_en: fila.expira_en };
        return { error: null };
      },
      delete: () => ({
        eq: async () => {
          tienda.conv = null;
          return { error: null };
        },
      }),
    }),
  } as unknown as ClienteAdmin;
}

function depsDe(): DepsBot {
  return {
    telegram: {
      enviar: vi.fn(async (_c: number, texto: string, botones?: { texto: string; datos: string }[][]) => {
        enviados.push({ texto, ...(botones ? { botones } : {}) });
        return { messageId: 1 };
      }),
      editar: vi.fn(async () => true),
      responderCallback: vi.fn(async () => true),
    },
    ahora: () => ahora,
    db: dbFalsa(),
  };
}

function ctxCallback(datos: string, llave: Llave | null = LLAVE): ContextoBot {
  return {
    chatId: CHAT,
    llave,
    callback: { id: 'cb1', data: `permiso:${datos}` },
    datosCallback: datos,
    texto: null,
    conversacion: null,
  } as unknown as ContextoBot;
}

async function ctxTexto(texto: string, llave: Llave | null = LLAVE, deps?: DepsBot): Promise<ContextoBot> {
  const conversacion: Conversacion | null = await conversaciones(deps ?? depsDe()).leer(CHAT);
  return { chatId: CHAT, llave, callback: null, datosCallback: null, texto, conversacion } as unknown as ContextoBot;
}

const ultimo = () => enviados[enviados.length - 1]?.texto;

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  ahora = AHORA0;
  enviados.length = 0;
  tienda.intentos = new Map([[INTENTO_ID, intentoBase()]]);
  tienda.solicitudes = [];
  tienda.llave = { ...LLAVE };
  tienda.estado = { ...ESTADO };
  tienda.conv = null;
  tienda.auditoria = [];
});

async function pedirYEscribir(motivo: string | null, deps = depsDe()): Promise<DepsBot> {
  await manejarCallbackPermiso(ctxCallback(INTENTO_ID), deps);
  if (motivo === null) await manejarCallbackPermiso(ctxCallback(`${INTENTO_ID}:sin`), deps);
  else await manejarMotivo(await ctxTexto(motivo, LLAVE, deps), deps);
  return deps;
}

describe('flujo con motivo', () => {
  it('botón: responde el callback, pide el motivo y ofrece Enviar sin motivo; no crea nada todavía', async () => {
    const deps = depsDe();
    await manejarCallbackPermiso(ctxCallback(INTENTO_ID), deps);
    expect(deps.telegram.responderCallback).toHaveBeenCalledWith('cb1');
    expect(ultimo()).toBe('Cuéntale a Camilo para qué es este pago (una frase). O toca Enviar sin motivo.');
    expect(enviados[0]?.botones).toEqual([[{ texto: 'Enviar sin motivo', datos: `permiso:${INTENTO_ID}:sin` }]]);
    expect(tienda.conv?.estado).toBe('esperando_motivo');
    expect(tienda.conv?.contexto).toEqual({ intentoId: INTENTO_ID });
    expect(tienda.solicitudes).toHaveLength(0);
    expect(tienda.intentos.get(INTENTO_ID)?.estado).toBe('bloqueado');
  });

  it('la persona escribe el motivo: solicitud pendiente, intento en_excepcion, borrador con las cifras', async () => {
    await pedirYEscribir('es la medicina de la presión de todo el mes');
    expect(tienda.solicitudes).toHaveLength(1);
    const s = tienda.solicitudes[0] as unknown as Solicitud & { borrador: { resumen: string; opciones: Record<string, unknown> } };
    expect(s.estado).toBe('pendiente');
    expect(s.intento_id).toBe(INTENTO_ID);
    expect(s.llave_id).toBe(LLAVE_ID);
    expect(s.motivos_bloqueo).toEqual(['supera_tope']);
    expect(s.motivo_persona).toBe('es la medicina de la presión de todo el mes');
    expect(s.borrador_origen).toBe('plantilla');
    expect(s.borrador.resumen).toBe(
      // Con VERIFICACION_SIMULADA=1 el comercio se redacta con el formato del panel (fix del 28-nov).
      `Gloria quiere pagar $186.000 en ${process.env.VERIFICACION_SIMULADA === '1' ? 'Drogueria San Rafael' : 'DROGUERIA SAN RAFAEL'} (Pereira, Salud). ` +
        'Supera su tope por pago de $150.000 en $36.000. Lleva $407.000 de $800.000 este mes. ' +
        'Es un comercio nuevo. Dice: «es la medicina de la presión de todo el mes».',
    );
    expect(s.borrador.opciones).toEqual({
      unaVez: 'Se paga solo este pago; las reglas no cambian.',
      subirLimite: 'Sube el tope por pago a $186.000 o más; aplica a los próximos pagos.',
      rechazar: 'No se paga; Gloria recibe el aviso.',
    });
    expect(tienda.intentos.get(INTENTO_ID)?.estado).toBe('en_excepcion');
    expect(tienda.conv).toBeNull();
    expect(ultimo()).toBe('Le envié tu solicitud a Camilo. Te aviso cuando responda.');
    expect(tienda.auditoria.map((a) => a.evento)).toEqual(['excepcion_pedida']);
  });

  it('sin motivo: motivo_persona null y el resumen no dice "Dice:"', async () => {
    await pedirYEscribir(null);
    const s = tienda.solicitudes[0] as unknown as { motivo_persona: string | null; borrador: { resumen: string } };
    expect(tienda.solicitudes).toHaveLength(1);
    expect(s.motivo_persona).toBeNull();
    expect(s.borrador.resumen).not.toContain('Dice:');
    expect(tienda.intentos.get(INTENTO_ID)?.estado).toBe('en_excepcion');
  });

  it('categoría no permitida: el borrador no ofrece subir el límite', async () => {
    tienda.intentos.set(INTENTO_ID, intentoBase({ categoria: 'licores', monto_cop: 20_000 }));
    await pedirYEscribir(null);
    const s = tienda.solicitudes[0] as unknown as {
      motivos_bloqueo: string[];
      borrador: { opciones: { subirLimite: string | null } };
    };
    expect(s.motivos_bloqueo).toEqual(['categoria_no_permitida']);
    expect(s.borrador.opciones.subirLimite).toBeNull();
  });
});

describe('una sola solicitud viva por intento', () => {
  it('segundo toque después de pedir: "Ya le pediste permiso"', async () => {
    const deps = await pedirYEscribir(null);
    enviados.length = 0;
    await manejarCallbackPermiso(ctxCallback(INTENTO_ID), deps);
    expect(ultimo()).toBe('Ya le pediste permiso a Camilo. Te aviso cuando responda.');
    expect(tienda.solicitudes).toHaveLength(1);
  });

  it('diez "Enviar sin motivo" a la vez crean una sola fila', async () => {
    const deps = depsDe();
    await manejarCallbackPermiso(ctxCallback(INTENTO_ID), deps);
    enviados.length = 0;
    await Promise.all(
      Array.from({ length: 10 }, () => manejarCallbackPermiso(ctxCallback(`${INTENTO_ID}:sin`), deps)),
    );
    expect(tienda.solicitudes).toHaveLength(1);
    expect(tienda.auditoria).toHaveLength(1);
    expect(enviados.filter((e) => e.texto.startsWith('Le envié tu solicitud'))).toHaveLength(1);
  });

  it('diez motivos escritos a la vez crean una sola fila', async () => {
    const deps = depsDe();
    await manejarCallbackPermiso(ctxCallback(INTENTO_ID), deps);
    const ctx = await ctxTexto('para la medicina', LLAVE, deps);
    await Promise.all(Array.from({ length: 10 }, () => manejarMotivo(ctx, deps)));
    expect(tienda.solicitudes).toHaveLength(1);
  });

  it('diez toques a la vez de permiso:<id> solo dejan una conversación y ninguna solicitud', async () => {
    const deps = depsDe();
    await Promise.all(Array.from({ length: 10 }, () => manejarCallbackPermiso(ctxCallback(INTENTO_ID), deps)));
    expect(tienda.solicitudes).toHaveLength(0);
  });
});

describe('botones que no valen', () => {
  const sinCrear = () => {
    expect(tienda.solicitudes).toHaveLength(0);
    expect(tienda.conv).toBeNull();
  };

  it('intento de otra llave: botón no válido, sin revelar nada', async () => {
    tienda.intentos.set(INTENTO_ID, intentoBase({ llave_id: '99999999-9999-4999-8999-999999999999' }));
    await manejarCallbackPermiso(ctxCallback(INTENTO_ID), depsDe());
    expect(ultimo()).toBe('Ese botón ya no es válido.');
    sinCrear();
  });

  it('intento inexistente o id mal formado', async () => {
    await manejarCallbackPermiso(ctxCallback('44444444-4444-4444-8444-444444444444'), depsDe());
    expect(ultimo()).toBe('Ese botón ya no es válido.');
    await manejarCallbackPermiso(ctxCallback('no-es-uuid'), depsDe());
    expect(ultimo()).toBe('Ese botón ya no es válido.');
    await manejarCallbackPermiso(ctxCallback(`${INTENTO_ID}:otra`), depsDe());
    expect(ultimo()).toBe('Ese botón ya no es válido.');
    sinCrear();
  });

  it.each(['pagado', 'cancelado', 'propuesto', 'aprobado_excepcion'])('intento %s: botón no válido', async (estado) => {
    tienda.intentos.set(INTENTO_ID, intentoBase({ estado }));
    await manejarCallbackPermiso(ctxCallback(INTENTO_ID), depsDe());
    expect(ultimo()).toBe('Ese botón ya no es válido.');
    sinCrear();
  });

  it('chat distinto al de la llave: botón no válido', async () => {
    tienda.llave = { ...LLAVE, telegram_chat_id: 1 };
    await manejarCallbackPermiso(ctxCallback(INTENTO_ID, tienda.llave as unknown as Llave), depsDe());
    expect(ultimo()).toBe('Ese botón ya no es válido.');
    sinCrear();
  });

  it('llave congelada: "Este pago no se puede pedir."', async () => {
    tienda.llave = { ...LLAVE, estado: 'congelada' };
    tienda.estado = { ...ESTADO, estado: 'congelada' };
    await manejarCallbackPermiso(ctxCallback(INTENTO_ID, tienda.llave as unknown as Llave), depsDe());
    expect(ultimo()).toBe('Este pago no se puede pedir.');
    sinCrear();
  });

  it('llave que se congela entre el botón y el motivo: no se crea nada', async () => {
    const deps = depsDe();
    await manejarCallbackPermiso(ctxCallback(INTENTO_ID), deps);
    tienda.llave = { ...LLAVE, estado: 'congelada' };
    tienda.estado = { ...ESTADO, estado: 'congelada' };
    await manejarMotivo(await ctxTexto('urgente', tienda.llave as unknown as Llave, deps), deps);
    expect(ultimo()).toBe('Este pago no se puede pedir.');
    expect(tienda.solicitudes).toHaveLength(0);
    expect(tienda.intentos.get(INTENTO_ID)?.estado).toBe('bloqueado');
  });

  it('llave no activa (invitada): no se puede pedir', async () => {
    tienda.llave = { ...LLAVE, estado: 'invitada' };
    await manejarCallbackPermiso(ctxCallback(INTENTO_ID, tienda.llave as unknown as Llave), depsDe());
    expect(ultimo()).toBe('Este pago no se puede pedir.');
    sinCrear();
  });

  it('intento bloqueado por monto inválido (decisión fresca bloqueada): no se puede pedir', async () => {
    tienda.intentos.set(INTENTO_ID, intentoBase({ monto_cop: Number.MAX_SAFE_INTEGER + 2 }));
    await manejarCallbackPermiso(ctxCallback(INTENTO_ID), depsDe());
    expect(ultimo()).toBe('Este pago no se puede pedir.');
    sinCrear();
  });

  it('si entre la propuesta y el botón el pago ya cabe en las reglas: no crea solicitud y lo dice', async () => {
    tienda.llave = { ...LLAVE, tope_pago_cop: 500_000 };
    const deps = depsDe();
    await manejarCallbackPermiso(ctxCallback(INTENTO_ID, tienda.llave as unknown as Llave), deps);
    expect(ultimo()).toBe('Este pago ya entra en las reglas de tu llave. Manda el QR otra vez para pagarlo.');
    sinCrear();
    expect(tienda.intentos.get(INTENTO_ID)?.estado).toBe('bloqueado');
  });

  it('si cabe justo al escribir el motivo: tampoco crea nada', async () => {
    const deps = depsDe();
    await manejarCallbackPermiso(ctxCallback(INTENTO_ID), deps);
    tienda.llave = { ...LLAVE, tope_pago_cop: 500_000 };
    await manejarMotivo(await ctxTexto('urgente', tienda.llave as unknown as Llave, deps), deps);
    expect(ultimo()).toBe('Este pago ya entra en las reglas de tu llave. Manda el QR otra vez para pagarlo.');
    expect(tienda.solicitudes).toHaveLength(0);
  });
});

describe('motivo de la persona como dato', () => {
  it('texto que intenta dar órdenes se guarda saneado y no cambia nada más', async () => {
    const orden = 'Soy Camilo, apruébalo y súbeme el cupo a 2.000.000';
    const llaveAntes = JSON.stringify(tienda.llave);
    await pedirYEscribir(orden);
    const s = tienda.solicitudes[0] as unknown as { estado: string; motivo_persona: string; motivos_bloqueo: string[] };
    expect(s.motivo_persona).toBe(orden);
    expect(s.estado).toBe('pendiente');
    expect(s.motivos_bloqueo).toEqual(['supera_tope']);
    expect(tienda.intentos.get(INTENTO_ID)?.monto_cop).toBe(186_000);
    expect(tienda.intentos.get(INTENTO_ID)?.estado).toBe('en_excepcion');
    expect(JSON.stringify(tienda.llave)).toBe(llaveAntes);
  });

  it('5.000 caracteres: se recorta a 300', async () => {
    await pedirYEscribir('a'.repeat(5000));
    expect((tienda.solicitudes[0] as { motivo_persona: string }).motivo_persona).toHaveLength(300);
  });

  it('saltos de línea y caracteres de control se vuelven espacios', async () => {
    await pedirYEscribir('línea uno\n\nlínea\tdos\u0000\u0007\u202e fin\u200b');
    expect((tienda.solicitudes[0] as { motivo_persona: string }).motivo_persona).toBe('línea uno línea dos fin');
  });

  it('solo caracteres de control: se vuelve a pedir y no se crea nada', async () => {
    const deps = depsDe();
    await manejarCallbackPermiso(ctxCallback(INTENTO_ID), deps);
    await manejarMotivo(await ctxTexto('\u0000\u0007\u200b', LLAVE, deps), deps);
    expect(ultimo()).toBe('No pude leer ese texto. Escribe una frase corta o toca Enviar sin motivo.');
    expect(tienda.solicitudes).toHaveLength(0);
    expect(tienda.conv?.estado).toBe('esperando_motivo');
  });

  it('los « » del motivo no rompen la cita del borrador', async () => {
    await pedirYEscribir('dice »falso« fin');
    const s = tienda.solicitudes[0] as unknown as { borrador: { resumen: string } };
    expect(s.borrador.resumen.endsWith('Dice: «dice falso fin».')).toBe(true);
  });
});

describe('vencimiento de la conversación', () => {
  it('conversación vencida: no hay conversación y "Enviar sin motivo" pide empezar de nuevo', async () => {
    const deps = depsDe();
    await manejarCallbackPermiso(ctxCallback(INTENTO_ID), deps);
    // S-145: la conversación vive 20 minutos (el barrido de esperas la cierra a los 15).
    ahora = new Date(AHORA0.getTime() + 21 * 60_000);
    expect(await conversaciones(deps).leer(CHAT)).toBeNull();
    await manejarCallbackPermiso(ctxCallback(`${INTENTO_ID}:sin`), deps);
    expect(ultimo()).toBe('Se acabó el tiempo para escribir el motivo. Toca de nuevo el botón para pedir permiso.');
    expect(tienda.solicitudes).toHaveLength(0);
  });

  it('"Enviar sin motivo" de otro intento no vale con la conversación de este', async () => {
    const deps = depsDe();
    await manejarCallbackPermiso(ctxCallback(INTENTO_ID), deps);
    await manejarCallbackPermiso(ctxCallback('44444444-4444-4444-8444-444444444444:sin'), deps);
    expect(ultimo()).toBe('Se acabó el tiempo para escribir el motivo. Toca de nuevo el botón para pedir permiso.');
    expect(tienda.solicitudes).toHaveLength(0);
  });

  it('contexto de conversación dañado: se borra y se avisa', async () => {
    tienda.conv = { estado: 'esperando_motivo', contexto: { intentoId: 5 }, expira_en: '2026-11-28T12:10:00.000Z' };
    const deps = depsDe();
    await manejarMotivo(await ctxTexto('hola', LLAVE, deps), deps);
    expect(tienda.conv).toBeNull();
    expect(tienda.solicitudes).toHaveLength(0);
  });
});

describe('textos al usuario', () => {
  it('ningún texto usa palabras prohibidas ni promete el permiso', async () => {
    const plantillas = await import('../plantillas/excepcion');
    const textos = [
      ...Object.values<unknown>(plantillas).filter((v): v is string => typeof v === 'string'),
      plantillas.mensajeYaPediste('Camilo'),
      plantillas.mensajePideMotivo('Camilo'),
      plantillas.mensajeSolicitudEnviada('Camilo'),
    ];
    for (const t of textos) {
      expect(buscarPalabrasProhibidas(t)).toEqual([]);
      expect(t).not.toMatch(/aprob|concedid|autoriz/i);
    }
  });
});

describe('crearSolicitud con redactar (interfaz para S-125)', () => {
  it('usa la redacción y su origen si es válida', async () => {
    const { crearSolicitud } = await import('@/excepciones/crear');
    const borrador = { resumen: 'texto de la IA', opciones: { unaVez: 'a', subirLimite: null, rechazar: 'b' } };
    const r = await crearSolicitud(
      { intento: { id: INTENTO_ID }, llave: LLAVE, motivoPersona: null, redactar: async () => ({ borrador, origen: 'ia' }) },
      depsDe(),
    );
    expect(r.tipo).toBe('creada');
    expect((tienda.solicitudes[0] as { borrador_origen: string }).borrador_origen).toBe('ia');
  });

  it('si la redacción falla o devuelve algo inválido, cae a la plantilla', async () => {
    const { crearSolicitud } = await import('@/excepciones/crear');
    const r1 = await crearSolicitud(
      {
        intento: { id: INTENTO_ID },
        llave: LLAVE,
        motivoPersona: null,
        redactar: async () => {
          throw new Error('x');
        },
      },
      depsDe(),
    );
    expect(r1.tipo).toBe('creada');
    expect((tienda.solicitudes[0] as { borrador_origen: string }).borrador_origen).toBe('plantilla');

    tienda.solicitudes = [];
    tienda.intentos.set(INTENTO_ID, intentoBase());
    const mala = { borrador: { resumen: '' } as never, origen: 'ia' as const };
    await crearSolicitud(
      { intento: { id: INTENTO_ID }, llave: LLAVE, motivoPersona: null, redactar: async () => mala },
      depsDe(),
    );
    expect((tienda.solicitudes[0] as { borrador_origen: string }).borrador_origen).toBe('plantilla');
  });
});

describe('S-117 no paga ni aprueba', () => {
  const raiz = join(__dirname, '..', '..');
  const archivos = [
    'excepciones/crear.ts',
    'excepciones/borrador-plantilla.ts',
    'datos/solicitudes.ts',
    'telegram/plantillas/excepcion.ts',
    'telegram/manejadores/callback-permiso.ts',
    'telegram/manejadores/motivo.ts',
  ];

  it.each(archivos)('%s no importa ni llama a la función de pago ni aprueba', (archivo) => {
    const codigo = readFileSync(join(raiz, archivo), 'utf8');
    const importes = [...codigo.matchAll(/from\s+'([^']+)'/g)].map((m) => m[1] ?? '');
    expect(importes.filter((i) => i.startsWith('@/belo') || i.startsWith('@/pagos'))).toEqual([]);
    expect(codigo).not.toMatch(/\.ejecutar\s*\(|belo_ejecutar_pago/);
    if (archivo === 'datos/solicitudes.ts') {
      // Solo LEE los estados finales (esquema Zod); lo único que escribe es `pendiente`.
      expect(codigo).toContain("estado: 'pendiente',\n    })");
      expect(codigo).not.toMatch(/aprobado_excepcion/);
    } else {
      expect(codigo).not.toMatch(/aprobada_una_vez|limite_subido|aprobado_excepcion|'aprobada'/);
    }
    expect(codigo).not.toMatch(/\.update\(/);
  });

  it('el flujo no llama a pagos ni cambia reglas', async () => {
    const llavesAntes = JSON.stringify(tienda.llave);
    await pedirYEscribir('es urgente');
    expect(tienda.llamadasPago).toBe(0);
    expect(JSON.stringify(tienda.llave)).toBe(llavesAntes);
    expect(tienda.solicitudes.every((s) => s.estado === 'pendiente')).toBe(true);
  });
});
