import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const m = vi.hoisted(() => {
  const ids = new Set<number>();
  const estado = { caida: false };
  const tareas: (() => unknown)[] = [];
  return {
    ids,
    estado,
    tareas,
    procesarUpdate: vi.fn<(update: { update_id: number }, deps: unknown) => Promise<void>>(async () => undefined),
    db: {
      from: (tabla: string) => ({
        upsert: (fila: { update_id: number }) => ({
          select: async () => {
            if (tabla !== 'telegram_updates') throw new Error('tabla inesperada');
            await Promise.resolve(); // intercalar peticiones concurrentes
            if (estado.caida) return { data: null, error: { code: '08006' } };
            // Comprobar e insertar sin await de por medio: así se comporta la clave primaria.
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
vi.mock('@/telegram/procesar', async (original) => ({
  ...(await original<typeof import('@/telegram/procesar')>()),
  procesarUpdate: m.procesarUpdate,
}));

const ruta = await import('./route');

const SECRETO = 'Secreto_De_Prueba-123';
const URL_WEBHOOK = 'http://localhost/api/telegram/webhook';

function update(id: number) {
  return { update_id: id, message: { message_id: 1, chat: { id: 990000001, type: 'private' }, text: 'hola' } };
}

function peticion(cuerpo: string | null, secreto: string | null = SECRETO, cabecera = 'X-Telegram-Bot-Api-Secret-Token') {
  const headers = new Headers({ 'content-type': 'application/json' });
  if (secreto !== null) headers.set(cabecera, secreto);
  return new Request(URL_WEBHOOK, { method: 'POST', headers, body: cuerpo });
}

async function ejecutarTareas(): Promise<void> {
  for (const t of m.tareas.splice(0)) await t();
}

let avisos: ReturnType<typeof vi.spyOn>;
let errores: ReturnType<typeof vi.spyOn>;
const secretoPrevio = process.env.TELEGRAM_WEBHOOK_SECRET;

beforeEach(() => {
  process.env.TELEGRAM_WEBHOOK_SECRET = SECRETO;
  m.ids.clear();
  m.tareas.length = 0;
  m.estado.caida = false;
  m.procesarUpdate.mockClear();
  avisos = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  errores = vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  if (secretoPrevio === undefined) delete process.env.TELEGRAM_WEBHOOK_SECRET;
  else process.env.TELEGRAM_WEBHOOK_SECRET = secretoPrevio;
  vi.restoreAllMocks();
});

function registros(): string {
  return [...avisos.mock.calls, ...errores.mock.calls].map((c) => c.map(String).join(' ')).join('\n');
}

describe('configuración de la ruta', () => {
  it('runtime nodejs, maxDuration 60 y solo POST', () => {
    expect(ruta.runtime).toBe('nodejs');
    expect(ruta.maxDuration).toBe(60);
    expect(typeof ruta.POST).toBe('function');
    const exportados = Object.keys(ruta);
    for (const metodo of ['GET', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']) expect(exportados).not.toContain(metodo);
  });
});

describe('secreto', () => {
  it('sin cabecera → 401 sin procesar ni leer el cuerpo', async () => {
    const req = peticion(JSON.stringify(update(1)), null);
    const r = await ruta.POST(req);
    expect(r.status).toBe(401);
    expect(await r.text()).toBe('');
    expect(req.bodyUsed).toBe(false);
    expect(m.ids.size).toBe(0);
    expect(m.tareas).toHaveLength(0);
  });

  it.each([
    ['incorrecto', 'otro-secreto'],
    ['correcto en otras mayúsculas', SECRETO.toLowerCase()],
    ['más corto', SECRETO.slice(0, -1)],
    ['más largo', `${SECRETO}x`],
    ['vacío', ''],
  ])('%s → 401 con la misma respuesta', async (_n, secreto) => {
    const req = peticion(JSON.stringify(update(1)), secreto);
    const r = await ruta.POST(req);
    expect(r.status).toBe(401);
    expect(await r.text()).toBe('');
    expect(req.bodyUsed).toBe(false);
    expect(m.procesarUpdate).not.toHaveBeenCalled();
  });

  it('sin TELEGRAM_WEBHOOK_SECRET configurado → 401 para todo', async () => {
    delete process.env.TELEGRAM_WEBHOOK_SECRET;
    expect((await ruta.POST(peticion(JSON.stringify(update(1)), ''))).status).toBe(401);
    expect((await ruta.POST(peticion(JSON.stringify(update(1)), 'undefined'))).status).toBe(401);
  });

  it('correcto (nombre de cabecera en cualquier caja) → 200 y procesarUpdate una vez', async () => {
    const r = await ruta.POST(peticion(JSON.stringify(update(900000301)), SECRETO, 'x-telegram-bot-api-secret-token'));
    expect(r.status).toBe(200);
    expect(m.procesarUpdate).not.toHaveBeenCalled(); // todavía no: va en after()
    await ejecutarTareas();
    expect(m.procesarUpdate).toHaveBeenCalledTimes(1);
    expect(m.procesarUpdate.mock.calls[0]?.[0]).toMatchObject({ update_id: 900000301 });
    expect(registros()).not.toContain(SECRETO);
  });
});

describe('cuerpo no confiable → 200 sin procesar', () => {
  const MARCA = 'CONTENIDO_PRIVADO_XYZ';
  it.each([
    ['no es JSON', `{"update_id": 1, ${MARCA}`],
    ['vacío', ''],
    ['un arreglo', `[{"update_id": 1, "text": "${MARCA}"}]`],
    ['sin update_id', JSON.stringify({ message: { message_id: 1, chat: { id: 1 }, text: MARCA } })],
    ['update_id no entero', JSON.stringify({ update_id: '1', message: { message_id: 1, chat: { id: 1 }, text: MARCA } })],
    ['de más de 1 MB', JSON.stringify({ update_id: 1, message: { message_id: 1, chat: { id: 1 }, text: MARCA + 'a'.repeat(1024 * 1024) } })],
  ])('%s', async (_n, cuerpo) => {
    const r = await ruta.POST(peticion(cuerpo));
    expect(r.status).toBe(200);
    await ejecutarTareas();
    expect(m.procesarUpdate).not.toHaveBeenCalled();
    expect(m.ids.size).toBe(0);
    expect(registros()).not.toContain(MARCA);
  });

  it('cuerpo nulo → 200 sin procesar', async () => {
    expect((await ruta.POST(peticion(null))).status).toBe(200);
    expect(m.procesarUpdate).not.toHaveBeenCalled();
  });

  it('content-length declarado de más de 1 MB → 200 sin leer', async () => {
    const req = peticion(JSON.stringify(update(1)));
    req.headers.set('content-length', String(2 * 1024 * 1024));
    expect((await ruta.POST(req)).status).toBe(200);
    expect(m.procesarUpdate).not.toHaveBeenCalled();
  });

  it('update de tipo desconocido (edited_message) → 200 y se ignora', async () => {
    const cuerpo = JSON.stringify({ update_id: 900000302, edited_message: { message_id: 1, chat: { id: 1 }, text: 'x' } });
    expect((await ruta.POST(peticion(cuerpo))).status).toBe(200);
    await ejecutarTareas();
    expect(m.procesarUpdate).not.toHaveBeenCalled();
  });
});

describe('idempotencia por update_id', () => {
  it('el mismo update_id dos veces seguidas → 200 ambas y procesarUpdate una vez', async () => {
    const cuerpo = JSON.stringify(update(900000303));
    expect((await ruta.POST(peticion(cuerpo))).status).toBe(200);
    expect((await ruta.POST(peticion(cuerpo))).status).toBe(200);
    await ejecutarTareas();
    expect(m.procesarUpdate).toHaveBeenCalledTimes(1);
  });

  it('10 copias a la vez → 10 respuestas 200 y procesarUpdate una vez', async () => {
    const cuerpo = JSON.stringify(update(900000304));
    const rs = await Promise.all(Array.from({ length: 10 }, () => ruta.POST(peticion(cuerpo))));
    expect(rs.map((r) => r.status)).toEqual(Array(10).fill(200));
    await ejecutarTareas();
    expect(m.procesarUpdate).toHaveBeenCalledTimes(1);
  });

  it('mismo message_id con distinto update_id → se procesan los dos', async () => {
    await ruta.POST(peticion(JSON.stringify(update(900000305))));
    await ruta.POST(peticion(JSON.stringify(update(900000306))));
    await ejecutarTareas();
    expect(m.procesarUpdate).toHaveBeenCalledTimes(2);
  });

  it('si la base falla al registrar → 503 sin procesar (Telegram reintenta)', async () => {
    m.estado.caida = true;
    const r = await ruta.POST(peticion(JSON.stringify(update(900000307))));
    expect(r.status).toBe(503);
    await ejecutarTareas();
    expect(m.procesarUpdate).not.toHaveBeenCalled();
  });
});
