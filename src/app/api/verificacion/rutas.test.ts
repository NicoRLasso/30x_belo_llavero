/**
 * S-167: las dos rutas públicas de la verificación. El canje, el cliente admin
 * y Telegram son dobles; aquí se prueba la frontera HTTP.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const m = vi.hoisted(() => ({ consultar: vi.fn(), confirmar: vi.fn(), admin: vi.fn(), telegram: vi.fn() }));
vi.mock('@/verificacion/canjear', () => ({ consultarEnlace: m.consultar, confirmarEnlace: m.confirmar }));
vi.mock('@/datos/admin', () => ({ crearClienteAdmin: m.admin }));
vi.mock('@/telegram/procesar', () => ({ telegramTolerante: m.telegram }));

const estado = await import('./estado/route');
const confirmar = await import('./confirmar/route');

const TOKEN = 'A'.repeat(43);
const RUTAS = [
  ['estado', estado, m.consultar, '/api/verificacion/estado'],
  ['confirmar', confirmar, m.confirmar, '/api/verificacion/confirmar'],
] as const;

let logs: string[];

beforeEach(() => {
  vi.clearAllMocks();
  logs = [];
  const guardar = (...a: unknown[]) => void logs.push(a.map(String).join(' '));
  vi.spyOn(console, 'error').mockImplementation(guardar);
  vi.spyOn(console, 'warn').mockImplementation(guardar);
  vi.spyOn(console, 'log').mockImplementation(guardar);
  vi.stubEnv('VERIFICACION_SIMULADA', '1');
  vi.stubEnv('APP_URL', 'https://llavero.example');
  m.admin.mockReturnValue({});
  m.telegram.mockReturnValue({});
  m.consultar.mockResolvedValue({ estado: 'invalido' });
  m.confirmar.mockResolvedValue({ estado: 'pagado', comercio: 'Tienda Don Jose', montoCop: 35_000 });
});
afterEach(() => {
  vi.unstubAllEnvs();
});

const pedir = (ruta: { POST: (r: Request) => Promise<Response> }, path: string, body: string, cabeceras: Record<string, string> = {}) =>
  ruta.POST(new Request(`https://llavero.example${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...cabeceras }, body }));

function cabecerasSeguras(r: Response): void {
  expect(r.headers.get('cache-control')).toBe('no-store');
  expect(r.headers.get('referrer-policy')).toBe('no-referrer');
  expect(r.headers.get('x-robots-tag')).toBe('noindex');
  expect(r.headers.get('set-cookie')).toBeNull();
}

describe.each(RUTAS)('POST /api/verificacion/%s', (_nombre, ruta, canje, path) => {
  it('runtime de Node, dinámica y solo POST', () => {
    expect(ruta.runtime).toBe('nodejs');
    expect(ruta.dynamic).toBe('force-dynamic');
    expect(Object.keys(ruta).filter((k) => /^[A-Z]+$/.test(k))).toEqual(['POST']);
  });

  it('token válido → 200 con la respuesta del canje y las cabeceras', async () => {
    const r = await pedir(ruta, path, JSON.stringify({ token: TOKEN }));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual(await canje.mock.results[0]?.value);
    expect(canje).toHaveBeenCalledWith(TOKEN, expect.objectContaining({ db: {}, telegram: {} }));
    cabecerasSeguras(r);
  });

  it('Origin propio → 200; Origin ajeno → 403 sin canjear', async () => {
    expect((await pedir(ruta, path, JSON.stringify({ token: TOKEN }), { origin: 'https://llavero.example' })).status).toBe(200);
    const r = await pedir(ruta, path, JSON.stringify({ token: 'x' }), { origin: 'https://otro.example' });
    expect(r.status).toBe(403);
    cabecerasSeguras(r);
    expect(canje).toHaveBeenCalledTimes(1);
  });

  it('Origin presente pero APP_URL sin configurar → 403', async () => {
    vi.stubEnv('APP_URL', '');
    expect((await pedir(ruta, path, JSON.stringify({ token: TOKEN }), { origin: 'https://llavero.example' })).status).toBe(403);
    expect(canje).not.toHaveBeenCalled();
  });

  it('cuerpo de más de 1 KB → 400 invalido sin canjear', async () => {
    const r = await pedir(ruta, path, JSON.stringify({ token: TOKEN, relleno: 'x'.repeat(1100) }));
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual({ estado: 'invalido' });
    cabecerasSeguras(r);
    expect(canje).not.toHaveBeenCalled();
  });

  it.each([
    ['no JSON', 'token=abc'],
    ['token corto', JSON.stringify({ token: 'x' })],
    ['token con caracteres fuera de base64url', JSON.stringify({ token: `${'A'.repeat(42)}=` })],
    ['campo extra', JSON.stringify({ token: TOKEN, intentoId: 'abc' })],
    ['sin token', JSON.stringify({})],
    ['arreglo', JSON.stringify([TOKEN])],
  ])('%s → 400 invalido, sin canjear y sin registrar el cuerpo', async (_caso, body) => {
    const r = await pedir(ruta, path, body);
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual({ estado: 'invalido' });
    expect(canje).not.toHaveBeenCalled();
    expect(logs.join(' ')).not.toContain(body);
  });

  it.each(['', '0', 'true'])('interruptor %j → 200 desactivado sin canjear ni crear el cliente', async (valor) => {
    vi.stubEnv('VERIFICACION_SIMULADA', valor);
    const r = await pedir(ruta, path, JSON.stringify({ token: TOKEN }));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ estado: 'desactivado' });
    expect(canje).not.toHaveBeenCalled();
    expect(m.admin).not.toHaveBeenCalled();
    cabecerasSeguras(r);
  });

  it('si falta la configuración de la base no lanza ni registra el token', async () => {
    m.admin.mockImplementation(() => {
      throw new Error('sin configuración');
    });
    const r = await pedir(ruta, path, JSON.stringify({ token: TOKEN }));
    expect(r.status).toBe(200);
    expect(['invalido', 'error']).toContain(((await r.json()) as { estado: string }).estado);
    expect(logs.join(' ')).not.toContain(TOKEN);
  });
});
