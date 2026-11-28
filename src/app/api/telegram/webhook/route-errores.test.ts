/**
 * Camino de error de punta a punta: ruta real + procesarUpdate real + enrutador
 * real; solo se simulan la base, la llave, `after` y `fetch` hacia Telegram.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const m = vi.hoisted(() => {
  const ids = new Set<number>();
  const tareas: (() => unknown)[] = [];
  return {
    ids,
    tareas,
    texto: vi.fn(),
    db: {
      from: () => ({
        upsert: (fila: { update_id: number }) => ({
          select: async () => {
            if (ids.has(fila.update_id)) return { data: [], error: null };
            ids.add(fila.update_id);
            return { data: [{ update_id: fila.update_id }], error: null };
          },
        }),
      }),
    },
  };
});

vi.mock('next/server', () => ({ after: (t: () => unknown) => m.tareas.push(t) }));
vi.mock('@/datos/admin', () => ({ crearClienteAdmin: () => m.db }));
vi.mock('@/datos/llaves', () => ({
  llavePorChat: async () => ({ id: '11111111-1111-4111-8111-111111111111', dueno_id: '22222222-2222-4222-8222-222222222222' }),
}));
vi.mock('@/telegram/conversacion', () => ({ conversaciones: () => ({ leer: async () => null }) }));
vi.mock('@/telegram/manejadores/texto', () => ({ manejarTexto: m.texto }));

const { POST } = await import('./route');
const { MENSAJE_ERROR_GENERICO } = await import('@/telegram/procesar');

const SECRETO = 'Secreto_De_Prueba-123';
const TOKEN = '123456:ABC-token_secreto';
const PRIVADO = 'mi clave es 4321';

const previos = { secreto: process.env.TELEGRAM_WEBHOOK_SECRET, token: process.env.TELEGRAM_BOT_TOKEN };
let fetchMock: ReturnType<typeof vi.fn>;
let errores: ReturnType<typeof vi.spyOn>;
let avisos: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  process.env.TELEGRAM_WEBHOOK_SECRET = SECRETO;
  process.env.TELEGRAM_BOT_TOKEN = TOKEN;
  m.ids.clear();
  m.tareas.length = 0;
  m.texto.mockReset();
  fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true, result: { message_id: 3 } })));
  vi.stubGlobal('fetch', fetchMock);
  errores = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  avisos = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  for (const [k, v] of [['TELEGRAM_WEBHOOK_SECRET', previos.secreto], ['TELEGRAM_BOT_TOKEN', previos.token]] as const) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function peticion(id: number): Request {
  return new Request('http://localhost/api/telegram/webhook', {
    method: 'POST',
    headers: { 'X-Telegram-Bot-Api-Secret-Token': SECRETO },
    body: JSON.stringify({ update_id: id, message: { message_id: 1, chat: { id: 990000001, type: 'private' }, text: PRIVADO } }),
  });
}

function textosEnviados(): string[] {
  return fetchMock.mock.calls
    .filter((c) => String(c[0]).endsWith('/sendMessage'))
    .map((c) => (JSON.parse(String((c[1] as RequestInit).body)) as { text: string }).text);
}

describe('un manejador que lanza', () => {
  it('la ruta ya respondió 200; se registra sin datos; mensaje genérico; un reintento no repite efectos', async () => {
    m.texto.mockRejectedValue(new Error(`explotó con ${PRIVADO}`));

    const r = await POST(peticion(900000401));
    expect(r.status).toBe(200);
    expect(m.texto).not.toHaveBeenCalled(); // la respuesta salió antes de procesar

    for (const t of m.tareas.splice(0)) await expect(Promise.resolve(t())).resolves.toBeUndefined();
    expect(m.texto).toHaveBeenCalledTimes(1);
    expect(textosEnviados()).toEqual([MENSAJE_ERROR_GENERICO]);

    const log = [...errores.mock.calls, ...avisos.mock.calls].map((c) => c.map(String).join(' ')).join('\n');
    expect(log).toContain('900000401');
    expect(log).not.toContain('4321');
    expect(log).not.toContain(TOKEN);
    expect(log).not.toContain(SECRETO);

    // Telegram (o alguien) reenvía el mismo update: queda marcado, no se vuelve a procesar.
    expect((await POST(peticion(900000401))).status).toBe(200);
    expect(m.tareas).toHaveLength(0);
    expect(m.texto).toHaveBeenCalledTimes(1);
  });

  it('si Telegram rechaza el envío, el procesamiento termina normal', async () => {
    fetchMock.mockImplementation(
      async () => new Response(JSON.stringify({ ok: false, error_code: 400, description: 'Bad Request: chat not found' }), { status: 400 }),
    );
    m.texto.mockImplementation(async (ctx: { chatId: number }, deps: { telegram: { enviar: (c: number, t: string) => Promise<unknown> } }) => {
      expect(await deps.telegram.enviar(ctx.chatId, 'hola')).toBeNull();
    });
    expect((await POST(peticion(900000402))).status).toBe(200);
    for (const t of m.tareas.splice(0)) await t();
    expect(m.texto).toHaveBeenCalledTimes(1);
    expect(errores).not.toHaveBeenCalled();
  });
});
