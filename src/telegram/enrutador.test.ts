import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClienteAdmin } from '@/datos/admin';
import type { Llave } from '@/datos/llaves';
import type { ContextoBot, Conversacion, DepsBot } from './contexto';
import { updateSchema, type Update } from './tipos';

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

const { enrutar, MENSAJE_SIN_LLAVE, MENSAJE_TIPO_NO_SOPORTADO } = await import('./enrutador');

const manejadores = [m.start, m.imagen, m.codigo, m.monto, m.motivo, m.texto, m.pago, m.permiso, m.menu];

function fixture(nombre: string): Update {
  const crudo: unknown = JSON.parse(readFileSync(join(__dirname, 'fixtures', `${nombre}.json`), 'utf8'));
  return updateSchema.parse(crudo);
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

  it.each(['voz', 'sticker', 'ubicacion', 'documento-pdf'])('8. %s: mensaje fijo, ningún manejador', async (nombre) => {
    await enrutar(fixture(nombre), deps);
    for (const h of manejadores) expect(h).not.toHaveBeenCalled();
    expect(deps.telegram.enviar).toHaveBeenCalledWith(990000001, MENSAJE_TIPO_NO_SOPORTADO);
  });

  it('update de tipo desconocido (edited_message): se ignora sin tocar la base', async () => {
    await enrutar(fixture('edited-message'), deps);
    for (const h of manejadores) expect(h).not.toHaveBeenCalled();
    expect(m.llavePorChat).not.toHaveBeenCalled();
    expect(deps.telegram.enviar).not.toHaveBeenCalled();
  });
});
