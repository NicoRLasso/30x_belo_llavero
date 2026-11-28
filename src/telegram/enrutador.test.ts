import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClienteAdmin } from '@/datos/admin';
import type { Llave } from '@/datos/llaves';
import type { ContextoBot, Conversacion, DepsBot } from './contexto';
import { updateSchema, type Mensaje, type Update } from './tipos';

vi.mock('server-only', () => ({}));

const m = vi.hoisted(() => ({
  llavePorChat: vi.fn(),
  leer: vi.fn(),
  start: vi.fn(),
  imagen: vi.fn(),
  codigo: vi.fn(),
  monto: vi.fn(),
  motivo: vi.fn(),
  texto: vi.fn(),
  pago: vi.fn(),
  permiso: vi.fn(),
  menu: vi.fn(),
  ayuda: vi.fn(),
  cupo: vi.fn(),
  pagos: vi.fn(),
  enviarMenu: vi.fn(),
}));

vi.mock('@/datos/llaves', () => ({ llavePorChat: m.llavePorChat }));
vi.mock('./conversacion', () => ({ conversaciones: () => ({ leer: m.leer }) }));
vi.mock('./manejadores/start', () => ({ manejarStart: m.start }));
vi.mock('./manejadores/foto', () => ({ manejarImagen: m.imagen, manejarCodigo: m.codigo }));
vi.mock('./manejadores/monto', () => ({ manejarMonto: m.monto }));
vi.mock('./manejadores/motivo', () => ({ manejarMotivo: m.motivo }));
vi.mock('./manejadores/texto', () => ({ manejarTexto: m.texto }));
vi.mock('./manejadores/callback-pago', () => ({ manejarCallbackPago: m.pago }));
vi.mock('./manejadores/callback-permiso', () => ({ manejarCallbackPermiso: m.permiso }));
vi.mock('./manejadores/callback-menu', () => ({ manejarCallbackMenu: m.menu }));
vi.mock('./menu', () => ({
  responderAyuda: m.ayuda,
  responderCupo: m.cupo,
  responderPagos: m.pagos,
  enviarMenu: m.enviarMenu,
}));

const {
  enrutar,
  MENSAJE_SIN_LLAVE,
  RESPUESTA_AUDIO,
  RESPUESTA_STICKER,
  RESPUESTA_ARCHIVO,
  RESPUESTA_OTRO,
  respuestaParaTipo,
} = await import('./enrutador');

const manejadores = [m.start, m.imagen, m.codigo, m.monto, m.motivo, m.texto, m.pago, m.permiso, m.menu, m.ayuda, m.cupo, m.pagos, m.enviarMenu];

function fixture(nombre: string): Update {
  const crudo: unknown = JSON.parse(readFileSync(join(__dirname, 'fixtures', `${nombre}.json`), 'utf8'));
  return updateSchema.parse(crudo);
}

/** Mensaje validado por `updateSchema` con campos extra (los campos que el esquema no lee se descartan). */
function mensajeCon(extra: Record<string, unknown>): Mensaje {
  const update = updateSchema.parse({ update_id: 1, message: { message_id: 1, chat: { id: 1 }, ...extra } });
  if (!update.message) throw new Error('el update no trae mensaje');
  return update.message;
}

const LLAVE: Llave = {
  id: '11111111-1111-4111-8111-111111111111',
  dueno_id: '22222222-2222-4222-8222-222222222222',
  nombre: 'Mamá',
  relacion: 'madre',
  ciudad: 'Bogotá',
  estado: 'activa',
  telegram_chat_id: 990000001,
  periodo: 'mensual',
  cupo_cop: 800_000,
  tope_pago_cop: 200_000,
  categorias: ['mercado', 'salud'],
  max_pagos_dia: 5,
  nota_estado: null,
  creado_en: '2026-11-28T00:00:00Z',
};

let deps: DepsBot & {
  telegram: { enviar: ReturnType<typeof vi.fn>; editar: ReturnType<typeof vi.fn>; responderCallback: ReturnType<typeof vi.fn> };
};

beforeEach(() => {
  vi.clearAllMocks();
  m.llavePorChat.mockResolvedValue(LLAVE);
  m.leer.mockResolvedValue(null);
  deps = {
    telegram: {
      enviar: vi.fn().mockResolvedValue({ messageId: 1 }),
      editar: vi.fn().mockResolvedValue(true),
      responderCallback: vi.fn().mockResolvedValue(true),
    },
    ahora: () => new Date('2026-11-28T12:00:00Z'),
    db: {} as unknown as ClienteAdmin,
  };
});

function soloLlamado(fn: ReturnType<typeof vi.fn>): ContextoBot {
  for (const h of manejadores) {
    if (h === fn) expect(h).toHaveBeenCalledTimes(1);
    else expect(h).not.toHaveBeenCalled();
  }
  const ctx = fn.mock.calls[0]?.[0] as ContextoBot;
  expect(fn.mock.calls[0]?.[1]).toBe(deps);
  return ctx;
}

const FRASES_NO_AYUDA = [
  'ayuda médica',
  'es la ayuda del mes',
  'es para ayuda de mi nieta',
  'la ayuda de mi hijo',
  'mi hija me ayuda',
  'ayuda a mi vecina',
  'ayuda social',
  'pa la ayuda',
  'cómo pago el gas',
  'cómo pago la luz',
  'como se paga la luz',
  'como funciona el bus',
  'como funciona la droguería',
  'no entiendo la factura',
  'no entiendo nada del recibo',
  'no entiendo por qué',
  'no sé cómo agradecerle',
  'que hago con el cambio',
  'qué hago mañana',
];

describe('enrutador, reglas 1 a 8', () => {
  it('1. /start llega a start, también sin llave', async () => {
    m.llavePorChat.mockResolvedValue(null);
    await enrutar(fixture('start'), deps);
    const ctx = soloLlamado(m.start);
    expect(ctx.texto).toBe('/start abcDEF123_-');
    expect(ctx.llave).toBeNull();
    expect(deps.telegram.enviar).not.toHaveBeenCalled();
  });

  it('1. /start con llave llega a start con la llave', async () => {
    await enrutar(fixture('start'), deps);
    expect(soloLlamado(m.start).llave).toEqual(LLAVE);
  });

  it('2. chat sin llave: mensaje fijo y ningún manejador', async () => {
    m.llavePorChat.mockResolvedValue(null);
    for (const nombre of ['texto', 'foto', 'documento-imagen', 'codigo', 'voz', 'callback-pagar', 'callback-cancelar', 'callback-permiso', 'callback-menu', 'callback-desconocido']) {
      deps.telegram.enviar.mockClear();
      await enrutar(fixture(nombre), deps);
      expect(deps.telegram.enviar).toHaveBeenCalledTimes(1);
      expect(deps.telegram.enviar).toHaveBeenCalledWith(990000001, MENSAJE_SIN_LLAVE);
    }
    for (const h of manejadores) expect(h).not.toHaveBeenCalled();
    expect(m.leer).not.toHaveBeenCalled();
    // El botón sin llave también se responde, para que no quede cargando.
    expect(deps.telegram.responderCallback).toHaveBeenCalledTimes(5);
  });

  it.each([
    ['callback-pagar', m.pago, '3f1c2a9e-1111-4222-8333-944455556666'],
    ['callback-cancelar', m.pago, '3f1c2a9e-1111-4222-8333-944455556666'],
    ['callback-permiso', m.permiso, '3f1c2a9e-1111-4222-8333-944455556666'],
    ['callback-menu', m.menu, 'saldo'],
  ])('3. %s llega a su manejador con datosCallback sin prefijo', async (nombre, fn, resto) => {
    await enrutar(fixture(nombre), deps);
    const ctx = soloLlamado(fn);
    expect(ctx.datosCallback).toBe(resto);
    expect(ctx.callback?.data?.endsWith(resto)).toBe(true);
    expect(ctx.chatId).toBe(990000001);
  });

  it.each(['callback-desconocido', 'callback-sin-datos'])('3. %s: solo responderCallback, sin error', async (nombre) => {
    await expect(enrutar(fixture(nombre), deps)).resolves.toBeUndefined();
    for (const h of manejadores) expect(h).not.toHaveBeenCalled();
    expect(deps.telegram.responderCallback).toHaveBeenCalledTimes(1);
    expect(deps.telegram.enviar).not.toHaveBeenCalled();
  });

  it('4. foto: llega la mayor', async () => {
    await enrutar(fixture('foto'), deps);
    expect(soloLlamado(m.imagen).imagen).toEqual({ fileId: 'foto-grande', origen: 'foto', bytes: 90000 });
  });

  it('4. documento image/* llega a manejarImagen', async () => {
    await enrutar(fixture('documento-imagen'), deps);
    expect(soloLlamado(m.imagen).imagen).toEqual({ fileId: 'doc-img', origen: 'documento', bytes: 12345 });
  });

  it('5. texto con forma de QR llega a manejarCodigo, recortado', async () => {
    await enrutar(fixture('codigo'), deps);
    const ctx = soloLlamado(m.codigo);
    expect(ctx.texto?.startsWith('000201')).toBe(true);
    expect(ctx.texto?.endsWith('6304ABCD')).toBe(true);
  });

  it('6. conversación esperando_monto → monto; esperando_motivo → motivo', async () => {
    const conv: Conversacion = { estado: 'esperando_monto', contexto: { intento: 'x' }, expiraEn: new Date('2026-11-28T12:05:00Z') };
    m.leer.mockResolvedValue(conv);
    await enrutar(fixture('texto'), deps);
    expect(soloLlamado(m.monto).conversacion).toEqual(conv);

    vi.clearAllMocks();
    m.llavePorChat.mockResolvedValue(LLAVE);
    m.leer.mockResolvedValue({ ...conv, estado: 'esperando_motivo' });
    await enrutar(fixture('texto'), deps);
    expect(soloLlamado(m.motivo).conversacion?.estado).toBe('esperando_motivo');
  });

  it('7. texto libre sin conversación llega a texto', async () => {
    await enrutar(fixture('texto'), deps);
    expect(soloLlamado(m.texto).texto).toBe('hola');
    expect(m.leer).toHaveBeenCalledWith(990000001);
  });

  describe('comandos y ayuda corta (S-134)', () => {
    function conTexto(texto: string): Update {
      const base = fixture('texto');
      return updateSchema.parse({ ...base, message: { ...base.message, text: texto } });
    }
    const monto: Conversacion = { estado: 'esperando_monto', contexto: { intento: 'x' }, expiraEn: new Date('2026-11-28T12:05:00Z') };
    const motivo: Conversacion = { ...monto, estado: 'esperando_motivo' };

    it.each([
      ['/ayuda', () => m.ayuda],
      ['/ayuda@LlaveroDemoBot', () => m.ayuda],
      ['/AYUDA', () => m.ayuda],
      ['/cupo', () => m.cupo],
      ['/pagos', () => m.pagos],
      ['/menu', () => m.enviarMenu],
      ['/menu@LlaveroDemoBot', () => m.enviarMenu],
    ])('%s llega a su respuesta con el mismo ctx y deps', async (texto, fn) => {
      await enrutar(conTexto(texto), deps);
      const ctx = soloLlamado(fn());
      expect(ctx.llave).toEqual(LLAVE);
      expect(m.leer).not.toHaveBeenCalled();
    });

    it('comando desconocido: menú con "No te entendí bien."', async () => {
      await enrutar(conTexto('/xyz'), deps);
      soloLlamado(m.enviarMenu);
      expect(m.enviarMenu).toHaveBeenCalledWith(expect.anything(), deps, 'No te entendí bien.');
    });

    it.each([
      ['esperando_monto', monto],
      ['esperando_motivo', motivo],
    ])('con %s vigente, /ayuda y "ayuda" responden la ayuda sin tocar la conversación', async (_n, conv) => {
      m.leer.mockResolvedValue(conv);
      for (const texto of ['/ayuda', 'ayuda', 'no entiendo', 'cómo pago?']) {
        vi.clearAllMocks();
        m.llavePorChat.mockResolvedValue(LLAVE);
        m.leer.mockResolvedValue(conv);
        await enrutar(conTexto(texto), deps);
        soloLlamado(m.ayuda);
      }
    });

    it.each([
      ['esperando_motivo', motivo, () => m.motivo],
      ['esperando_monto', monto, () => m.monto],
    ])('%s: ninguna de las 19 frases con una palabra de ayuda es ayuda; llega a su manejador', async (_n, conv, fn) => {
      for (const texto of FRASES_NO_AYUDA) {
        vi.clearAllMocks();
        m.llavePorChat.mockResolvedValue(LLAVE);
        m.leer.mockResolvedValue(conv);
        await enrutar(conTexto(texto), deps);
        expect(soloLlamado(fn()).texto).toBe(texto);
      }
    });

    it('sin conversación, las 19 frases llegan a texto y no a la ayuda del enrutador', async () => {
      for (const texto of FRASES_NO_AYUDA) {
        vi.clearAllMocks();
        m.llavePorChat.mockResolvedValue(LLAVE);
        m.leer.mockResolvedValue(null);
        await enrutar(conTexto(texto), deps);
        expect(soloLlamado(m.texto).texto).toBe(texto);
      }
    });

    it.each(['ayúdame por favor', 'ayudeme', 'necesito ayuda', 'no entendí', 'como funciona', 'no sé qué hacer', 'qué hago', 'Ayuda, mijo'])(
      'con motivo vigente, la frase cerrada %j sí responde la ayuda',
      async (texto) => {
        m.leer.mockResolvedValue(motivo);
        await enrutar(conTexto(texto), deps);
        soloLlamado(m.ayuda);
      },
    );

    it('un texto de ayuda de más de 30 caracteres sigue su camino (la conversación lo lee)', async () => {
      m.leer.mockResolvedValue(monto);
      await enrutar(conTexto('ayuda, no sé qué valor tengo que escribir aquí'), deps);
      soloLlamado(m.monto);
    });

    it('un valor con la conversación vigente no se toma como ayuda', async () => {
      m.leer.mockResolvedValue(monto);
      await enrutar(conTexto('18 mil'), deps);
      soloLlamado(m.monto);
    });
  });

  it.each([
    ['voz', RESPUESTA_AUDIO],
    ['audio', RESPUESTA_AUDIO],
    ['video-nota', RESPUESTA_AUDIO],
    ['sticker', RESPUESTA_STICKER],
    ['animacion', RESPUESTA_STICKER],
    ['documento-pdf', RESPUESTA_ARCHIVO],
    ['video', RESPUESTA_OTRO],
    ['ubicacion', RESPUESTA_OTRO],
    ['contacto', RESPUESTA_OTRO],
    ['encuesta', RESPUESTA_OTRO],
  ])('9. %s: respuesta amable con el menú, ningún manejador ni IA', async (nombre, texto) => {
    await enrutar(fixture(nombre), deps);
    for (const h of manejadores) {
      if (h !== m.enviarMenu) expect(h).not.toHaveBeenCalled();
    }
    expect(m.enviarMenu).toHaveBeenCalledTimes(1);
    const ctx = m.enviarMenu.mock.calls[0]?.[0] as ContextoBot;
    expect(m.enviarMenu.mock.calls[0]?.[1]).toBe(deps);
    expect(m.enviarMenu.mock.calls[0]?.[2]).toBe(texto);
    expect(ctx.chatId).toBe(990000001);
    expect(deps.telegram.enviar).not.toHaveBeenCalled();
  });

  it('9. los textos de S-135 son exactos', () => {
    expect(RESPUESTA_AUDIO).toBe('Todavía no puedo escuchar audios. Escríbeme con palabras, o mándame la foto del QR para pagar.');
    expect(RESPUESTA_STICKER).toBe('Para pagar, mándame la foto del QR del comercio. Si necesitas algo más, toca un botón.');
    expect(RESPUESTA_ARCHIVO).toBe('Ese archivo no lo puedo abrir. Mándame una foto del QR del comercio.');
    expect(RESPUESTA_OTRO).toBe('Eso no lo puedo leer. Escríbeme o mándame la foto del QR del comercio.');
  });

  it('9. respuestaParaTipo elige el texto por campo, con prioridad voz > sticker > archivo', () => {
    const documento = { file_id: 'd', file_unique_id: 'd' };
    expect(respuestaParaTipo(mensajeCon({ voice: {} }))).toBe(RESPUESTA_AUDIO);
    expect(respuestaParaTipo(mensajeCon({ audio: {} }))).toBe(RESPUESTA_AUDIO);
    expect(respuestaParaTipo(mensajeCon({ video_note: {} }))).toBe(RESPUESTA_AUDIO);
    expect(respuestaParaTipo(mensajeCon({ sticker: {} }))).toBe(RESPUESTA_STICKER);
    expect(respuestaParaTipo(mensajeCon({ animation: {} }))).toBe(RESPUESTA_STICKER);
    expect(respuestaParaTipo(mensajeCon({ document: documento }))).toBe(RESPUESTA_ARCHIVO);
    expect(respuestaParaTipo(mensajeCon({ voice: {}, document: documento }))).toBe(RESPUESTA_AUDIO);
    expect(respuestaParaTipo(mensajeCon({ location: { latitude: 1, longitude: 1 } }))).toBe(RESPUESTA_OTRO);
  });

  it('update de tipo desconocido (edited_message): se ignora sin tocar la base', async () => {
    await enrutar(fixture('edited-message'), deps);
    for (const h of manejadores) expect(h).not.toHaveBeenCalled();
    expect(m.llavePorChat).not.toHaveBeenCalled();
    expect(deps.telegram.enviar).not.toHaveBeenCalled();
  });
});
