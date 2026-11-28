import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  descargarArchivo,
  editarMensaje,
  enviarMensaje,
  ErrorTelegram,
  infoWebhook,
  COMANDOS_BOT,
  registrarComandos,
  registrarWebhook,
  responderCallback,
} from './cliente';

const TOKEN = '123456:ABC-token_secreto';

function ok(result: unknown): Response {
  return new Response(JSON.stringify({ ok: true, result }), { status: 200 });
}
function fallo(error_code: number, description: string, parameters?: object): Response {
  return new Response(JSON.stringify({ ok: false, error_code, description, parameters }), { status: error_code });
}

let fetchMock: ReturnType<typeof vi.fn>;

const tokenPrevio = process.env.TELEGRAM_BOT_TOKEN;

beforeEach(() => {
  process.env.TELEGRAM_BOT_TOKEN = TOKEN;
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  if (tokenPrevio === undefined) delete process.env.TELEGRAM_BOT_TOKEN;
  else process.env.TELEGRAM_BOT_TOKEN = tokenPrevio;
  vi.unstubAllGlobals();
});

describe('enviarMensaje', () => {
  it('envía el cuerpo exacto con botones y sin parse_mode', async () => {
    fetchMock.mockResolvedValueOnce(ok({ message_id: 77 }));
    const r = await enviarMensaje(42, 'Hola <b>', [
      [
        { texto: 'Pagar', datos: 'pg:abc:ok' },
        { texto: 'Cancelar', datos: 'pg:abc:no' },
      ],
    ]);
    expect(r).toEqual({ messageId: 77 });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`https://api.telegram.org/bot${TOKEN}/sendMessage`);
    expect(JSON.parse(init.body as string)).toEqual({
      chat_id: 42,
      text: 'Hola <b>',
      reply_markup: {
        inline_keyboard: [
          [
            { text: 'Pagar', callback_data: 'pg:abc:ok' },
            { text: 'Cancelar', callback_data: 'pg:abc:no' },
          ],
        ],
      },
    });
  });

  it('sin botones no manda reply_markup', async () => {
    fetchMock.mockResolvedValueOnce(ok({ message_id: 1 }));
    await enviarMensaje(1, 'x');
    const body = JSON.parse((fetchMock.mock.calls[0] as [string, RequestInit])[1].body as string);
    expect(body).toEqual({ chat_id: 1, text: 'x' });
  });

  it('datos de 65 bytes lanza sin llamar a la red; 64 pasa', async () => {
    await expect(enviarMensaje(1, 'x', [[{ texto: 'a', datos: 'a'.repeat(65) }]])).rejects.toBeInstanceOf(ErrorTelegram);
    expect(fetchMock).not.toHaveBeenCalled();
    fetchMock.mockResolvedValueOnce(ok({ message_id: 1 }));
    await enviarMensaje(1, 'x', [[{ texto: 'a', datos: 'a'.repeat(64) }]]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('cuenta bytes, no caracteres', async () => {
    await expect(enviarMensaje(1, 'x', [[{ texto: 'a', datos: 'ñ'.repeat(33) }]])).rejects.toBeInstanceOf(ErrorTelegram);
  });

  it('error 400 lanza ErrorTelegram sin el token en el mensaje', async () => {
    fetchMock.mockResolvedValueOnce(fallo(400, `Bad Request: chat not found (bot${TOKEN})`));
    const e = await enviarMensaje(1, 'x').catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ErrorTelegram);
    const err = e as ErrorTelegram;
    expect(err.codigo).toBe(400);
    expect(err.metodo).toBe('sendMessage');
    expect(err.message).not.toContain(TOKEN);
    expect(err.message).not.toContain('ABC-token');
  });

  it('un fallo de red no propaga la URL con el token', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError(`fetch failed https://api.telegram.org/bot${TOKEN}/sendMessage`));
    const e = (await enviarMensaje(1, 'x').catch((x: unknown) => x)) as ErrorTelegram;
    expect(e).toBeInstanceOf(ErrorTelegram);
    expect(e.message).not.toContain(TOKEN);
  });

  it('429 con retry_after: 1 reintenta una vez y funciona', async () => {
    fetchMock.mockResolvedValueOnce(fallo(429, 'Too Many Requests', { retry_after: 1 }));
    fetchMock.mockResolvedValueOnce(ok({ message_id: 5 }));
    const r = await enviarMensaje(1, 'x');
    expect(r.messageId).toBe(5);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('429 dos veces: un solo reintento y luego lanza', async () => {
    fetchMock.mockResolvedValue(fallo(429, 'Too Many Requests', { retry_after: 1 }));
    const e = (await enviarMensaje(1, 'x').catch((x: unknown) => x)) as ErrorTelegram;
    expect(e.codigo).toBe(429);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe('otros métodos', () => {
  it('editarMensaje usa editMessageText', async () => {
    fetchMock.mockResolvedValueOnce(ok(true));
    await editarMensaje(9, 3, 'nuevo');
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url.endsWith('/editMessageText')).toBe(true);
    expect(JSON.parse(init.body as string)).toEqual({ chat_id: 9, message_id: 3, text: 'nuevo' });
  });

  it('responderCallback usa answerCallbackQuery', async () => {
    fetchMock.mockResolvedValueOnce(ok(true));
    await responderCallback('cb1', 'Listo');
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url.endsWith('/answerCallbackQuery')).toBe(true);
    expect(JSON.parse(init.body as string)).toEqual({ callback_query_id: 'cb1', text: 'Listo' });
  });

  it('registrarWebhook manda secret_token, allowed_updates y drop_pending_updates', async () => {
    fetchMock.mockResolvedValueOnce(ok(true));
    await registrarWebhook('https://x.app/api/telegram/webhook', 'sec_1');
    const body = JSON.parse((fetchMock.mock.calls[0] as [string, RequestInit])[1].body as string);
    expect(body).toEqual({
      url: 'https://x.app/api/telegram/webhook',
      secret_token: 'sec_1',
      allowed_updates: ['message', 'callback_query'],
      drop_pending_updates: true,
    });
  });

  it('registrarComandos envía exactamente cupo, pagos y ayuda a setMyCommands', async () => {
    fetchMock.mockResolvedValueOnce(ok(true));
    await registrarComandos(COMANDOS_BOT);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`https://api.telegram.org/bot${TOKEN}/setMyCommands`);
    expect(JSON.parse(init.body as string)).toEqual({
      commands: [
        { command: 'cupo', description: 'Cuánto me queda' },
        { command: 'pagos', description: 'Mis pagos' },
        { command: 'ayuda', description: 'Cómo pagar con tu llave' },
      ],
    });
  });

  it('registrarComandos: los errores no incluyen el token', async () => {
    fetchMock.mockResolvedValueOnce(fallo(401, `Unauthorized bot${TOKEN}`));
    const e = await registrarComandos(COMANDOS_BOT).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ErrorTelegram);
    expect((e as ErrorTelegram).codigo).toBe(401);
    expect((e as ErrorTelegram).message).not.toContain(TOKEN);
    fetchMock.mockRejectedValueOnce(new Error(`fetch failed https://api.telegram.org/bot${TOKEN}/setMyCommands`));
    const e2 = await registrarComandos(COMANDOS_BOT).catch((x: unknown) => x);
    expect(String((e2 as Error).message)).not.toContain(TOKEN);
  });

  it('infoWebhook devuelve el resultado', async () => {
    fetchMock.mockResolvedValueOnce(ok({ url: 'https://x.app/api/telegram/webhook' }));
    expect(await infoWebhook()).toEqual({ url: 'https://x.app/api/telegram/webhook' });
  });
});

describe('descargarArchivo', () => {
  it('descarga los bytes desde la URL de archivos', async () => {
    fetchMock.mockResolvedValueOnce(ok({ file_path: 'photos/a.jpg', file_size: 3 }));
    fetchMock.mockResolvedValueOnce(new Response(new Uint8Array([1, 2, 3])));
    const bytes = await descargarArchivo('fid');
    expect(Array.from(bytes)).toEqual([1, 2, 3]);
    expect((fetchMock.mock.calls[1] as [string])[0]).toBe(`https://api.telegram.org/file/bot${TOKEN}/photos/a.jpg`);
  });

  it.each([
    '../../etc/passwd',
    'a/../../x',
    './x',
    '//evil.example/x',
    'https://evil.example/x',
    '@evil.example/x',
    'a.jpg?x=1',
    'a.jpg#f',
    'a b.jpg',
    '/abs/x.jpg',
    'a/./b',
    'a'.repeat(257),
    '',
  ])('file_path %j se rechaza sin llamar a la descarga', async (ruta) => {
    fetchMock.mockResolvedValueOnce(ok({ file_path: ruta }));
    const e = (await descargarArchivo('fid').catch((x: unknown) => x)) as ErrorTelegram;
    expect(e).toBeInstanceOf(ErrorTelegram);
    expect(e.message).not.toContain(TOKEN);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('una ruta normal sigue descargando y no sigue redirecciones', async () => {
    fetchMock.mockResolvedValueOnce(ok({ file_path: 'photos/file_12.jpg' }));
    fetchMock.mockResolvedValueOnce(new Response(new Uint8Array([9])));
    expect(Array.from(await descargarArchivo('fid'))).toEqual([9]);
    const [url, init] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(url).toBe(`https://api.telegram.org/file/bot${TOKEN}/photos/file_12.jpg`);
    expect(init.redirect).toBe('error');
  });

  it('rechaza si getFile declara más que maxBytes', async () => {
    fetchMock.mockResolvedValueOnce(ok({ file_path: 'p.jpg', file_size: 11 }));
    await expect(descargarArchivo('fid', 10)).rejects.toBeInstanceOf(ErrorTelegram);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('rechaza si el cuerpo real supera maxBytes aunque no lo declare', async () => {
    fetchMock.mockResolvedValueOnce(ok({ file_path: 'p.jpg' }));
    fetchMock.mockResolvedValueOnce(new Response(new Uint8Array(20)));
    const e = (await descargarArchivo('fid', 10).catch((x: unknown) => x)) as ErrorTelegram;
    expect(e).toBeInstanceOf(ErrorTelegram);
    expect(e.message).not.toContain(TOKEN);
  });
});
