import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClienteAdmin } from '@/datos/admin';
import type { Llave } from '@/datos/llaves';
import { ErrorTelegram } from './cliente';
import type { DepsBot } from './contexto';
import type { Update } from './tipos';

vi.mock('server-only', () => ({}));

const m = vi.hoisted(() => ({ llavePorChat: vi.fn(), texto: vi.fn() }));
vi.mock('@/datos/llaves', () => ({ llavePorChat: m.llavePorChat }));
vi.mock('./conversacion', () => ({ conversaciones: () => ({ leer: async () => null }) }));
vi.mock('./manejadores/texto', () => ({ manejarTexto: m.texto }));

const { MENSAJE_ERROR_GENERICO, marcarUpdateNuevo, procesarUpdate, telegramTolerante } = await import('./procesar');

const TEXTO_PRIVADO = 'mi cédula es 1234567890';
const update: Update = {
  update_id: 900000201,
  message: { message_id: 1, chat: { id: 990000001 }, text: TEXTO_PRIVADO },
};
const LLAVE = { id: '11111111-1111-4111-8111-111111111111', dueno_id: '22222222-2222-4222-8222-222222222222' } as Llave;

function clienteQueFalla() {
  const err = () => Promise.reject(new ErrorTelegram('sendMessage', 400, 'Bad Request: chat not found'));
  return { enviarMensaje: vi.fn(err), editarMensaje: vi.fn(err), responderCallback: vi.fn(err) };
}

let errores: ReturnType<typeof vi.spyOn>;
let avisos: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  vi.clearAllMocks();
  m.llavePorChat.mockResolvedValue(LLAVE);
  errores = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  avisos = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

function registros(): string {
  return [...errores.mock.calls, ...avisos.mock.calls].map((c) => c.map(String).join(' ')).join('\n');
}

describe('telegramTolerante', () => {
  it('si Telegram falla, devuelve null/false y no lanza; registra sin la descripción', async () => {
    const t = telegramTolerante(clienteQueFalla());
    await expect(t.enviar(1, 'hola')).resolves.toBeNull();
    await expect(t.editar(1, 2, 'hola')).resolves.toBe(false);
    await expect(t.responderCallback('cb')).resolves.toBe(false);
    expect(registros()).toContain('código 400');
    expect(registros()).not.toContain('chat not found');
  });

  it('si Telegram responde, devuelve el messageId y true', async () => {
    const t = telegramTolerante({
      enviarMensaje: vi.fn().mockResolvedValue({ messageId: 9 }),
      editarMensaje: vi.fn().mockResolvedValue(undefined),
      responderCallback: vi.fn().mockResolvedValue(undefined),
    });
    await expect(t.enviar(1, 'hola')).resolves.toEqual({ messageId: 9 });
    await expect(t.editar(1, 2, 'x')).resolves.toBe(true);
    await expect(t.responderCallback('cb', 'listo')).resolves.toBe(true);
  });
});

function depsCon(telegram: DepsBot['telegram']): DepsBot {
  return { telegram, ahora: () => new Date(), db: {} as unknown as ClienteAdmin };
}

describe('procesarUpdate', () => {
  it('si un manejador lanza: mensaje genérico, no propaga y registra sin el texto', async () => {
    m.texto.mockRejectedValue(new Error(`falló con ${TEXTO_PRIVADO}`));
    const telegram = { enviar: vi.fn().mockResolvedValue(null), editar: vi.fn(), responderCallback: vi.fn() };
    await expect(procesarUpdate(update, depsCon(telegram))).resolves.toBeUndefined();
    expect(telegram.enviar).toHaveBeenCalledWith(990000001, MENSAJE_ERROR_GENERICO);
    expect(registros()).toContain('900000201');
    expect(registros()).not.toContain('1234567890');
  });

  it('si la búsqueda de la llave lanza, también responde genérico y no propaga', async () => {
    m.llavePorChat.mockRejectedValue(new Error('base caída'));
    const telegram = { enviar: vi.fn().mockResolvedValue(null), editar: vi.fn(), responderCallback: vi.fn() };
    await expect(procesarUpdate(update, depsCon(telegram))).resolves.toBeUndefined();
    expect(telegram.enviar).toHaveBeenCalledWith(990000001, MENSAJE_ERROR_GENERICO);
    expect(m.texto).not.toHaveBeenCalled();
  });

  it('en un callback que falla, también responde el callback', async () => {
    m.llavePorChat.mockRejectedValue(new Error('x'));
    const telegram = { enviar: vi.fn().mockResolvedValue(null), editar: vi.fn(), responderCallback: vi.fn().mockResolvedValue(true) };
    const cb: Update = { update_id: 900000202, callback_query: { id: 'cb1', from: { id: 990000001 }, data: 'pagar:x' } };
    await procesarUpdate(cb, depsCon(telegram));
    expect(telegram.responderCallback).toHaveBeenCalledWith('cb1');
    expect(telegram.enviar).toHaveBeenCalledWith(990000001, MENSAJE_ERROR_GENERICO);
  });

  it('si enviar de Telegram falla, el manejador sigue y devuelve normalmente', async () => {
    const tolerante = telegramTolerante(clienteQueFalla());
    let siguio = false;
    m.texto.mockImplementation(async (ctx: { chatId: number }, deps: DepsBot) => {
      const r = await deps.telegram.enviar(ctx.chatId, 'respuesta');
      expect(r).toBeNull();
      siguio = true;
    });
    await expect(procesarUpdate(update, depsCon(tolerante))).resolves.toBeUndefined();
    expect(siguio).toBe(true);
    // No hubo error: no se registró como fallo del procesamiento.
    expect(errores).not.toHaveBeenCalled();
  });

  it('si incluso el envío genérico lanza, no propaga', async () => {
    m.texto.mockRejectedValue(new Error('x'));
    const telegram = { enviar: vi.fn().mockRejectedValue(new Error('y')), editar: vi.fn(), responderCallback: vi.fn() };
    await expect(procesarUpdate(update, depsCon(telegram))).resolves.toBeUndefined();
  });
});

describe('marcarUpdateNuevo', () => {
  function dbFalsa(resultado: { data: unknown; error: { code: string } | null }) {
    const select = vi.fn().mockResolvedValue(resultado);
    const upsert = vi.fn(() => ({ select }));
    return { db: { from: vi.fn(() => ({ upsert })) } as unknown as ClienteAdmin, upsert, select };
  }

  it('usa update_id con on conflict do nothing y returning', async () => {
    const f = dbFalsa({ data: [{ update_id: 5 }], error: null });
    await expect(marcarUpdateNuevo(f.db, 5)).resolves.toBe(true);
    expect(f.upsert).toHaveBeenCalledWith({ update_id: 5 }, { onConflict: 'update_id', ignoreDuplicates: true });
    expect(f.select).toHaveBeenCalledWith('update_id');
  });

  it('sin fila devuelta → repetido', async () => {
    await expect(marcarUpdateNuevo(dbFalsa({ data: [], error: null }).db, 5)).resolves.toBe(false);
  });

  it('error de base → lanza sin detalles', async () => {
    await expect(marcarUpdateNuevo(dbFalsa({ data: null, error: { code: '08006' } }).db, 5)).rejects.toThrow(
      'No se pudo registrar el update.',
    );
  });
});
