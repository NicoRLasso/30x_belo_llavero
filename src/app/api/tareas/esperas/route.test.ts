/**
 * S-145: la ruta del barrido. El barrido, el cliente admin y Telegram son dobles.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const m = vi.hoisted(() => ({ barrer: vi.fn(), admin: vi.fn(), telegram: vi.fn() }));
vi.mock('@/esperas/barrido', () => ({ barrerEsperas: m.barrer, MAX_ESPERAS_POR_BARRIDO: 50 }));
vi.mock('@/datos/admin', () => ({ crearClienteAdmin: m.admin }));
vi.mock('@/telegram/procesar', () => ({ telegramTolerante: m.telegram }));

const ruta = await import('./route');

const SECRETO = 'secreto-de-prueba-0123456789abcdefghij';
const pedir = (cabeceras: Record<string, string> = {}) =>
  ruta.POST(new Request('http://localhost/api/tareas/esperas', { method: 'POST', headers: cabeceras, body: '{}' }));

let logs: string[];

beforeEach(() => {
  vi.clearAllMocks();
  logs = [];
  const guardar = (...a: unknown[]) => void logs.push(a.map(String).join(' '));
  vi.spyOn(console, 'error').mockImplementation(guardar);
  vi.spyOn(console, 'warn').mockImplementation(guardar);
  vi.spyOn(console, 'log').mockImplementation(guardar);
  vi.stubEnv('TAREAS_SECRET', SECRETO);
  m.barrer.mockResolvedValue({ recordatorios: 2, cierres: 1 });
  m.admin.mockReturnValue({});
  m.telegram.mockReturnValue({});
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('POST /api/tareas/esperas', () => {
  it('runtime de Node', () => {
    expect(ruta.runtime).toBe('nodejs');
    expect(ruta.maxDuration).toBe(60);
  });

  it('sin cabecera → 401 y no barre', async () => {
    const r = await pedir();
    expect(r.status).toBe(401);
    expect(m.barrer).not.toHaveBeenCalled();
  });

  it('secreto incorrecto (o sin "Bearer", o con un carácter de más) → 401 y no barre', async () => {
    for (const valor of [`Bearer ${SECRETO}x`, `Bearer ${SECRETO.slice(0, -1)}`, SECRETO, `bearer ${SECRETO}`, 'Bearer ']) {
      const r = await pedir({ authorization: valor });
      expect(r.status).toBe(401);
    }
    expect(m.barrer).not.toHaveBeenCalled();
  });

  it('sin TAREAS_SECRET (o con menos de 32 caracteres) → 503 y no barre, aunque venga cabecera', async () => {
    vi.stubEnv('TAREAS_SECRET', '');
    expect((await pedir({ authorization: 'Bearer ' })).status).toBe(503);
    vi.stubEnv('TAREAS_SECRET', 'x'.repeat(31));
    expect((await pedir({ authorization: `Bearer ${'x'.repeat(31)}` })).status).toBe(503);
    expect(m.barrer).not.toHaveBeenCalled();
  });

  it('correcto → 200 con solo los conteos, tope de 50 por llamada', async () => {
    const r = await pedir({ authorization: `Bearer ${SECRETO}` });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ recordatorios: 2, cierres: 1 });
    expect(m.barrer).toHaveBeenCalledTimes(1);
    expect(m.barrer.mock.calls[0]?.[1]).toEqual({ limite: 50 });
  });

  it('si el barrido falla → 500 sin detalles', async () => {
    m.barrer.mockRejectedValue(new Error(`detalle interno ${SECRETO}`));
    const r = await pedir({ authorization: `Bearer ${SECRETO}` });
    expect(r.status).toBe(500);
    expect(await r.text()).not.toContain('detalle');
  });

  it('ningún registro contiene el secreto', async () => {
    m.barrer.mockRejectedValue(new Error(`fallo ${SECRETO}`));
    await pedir({ authorization: `Bearer ${SECRETO}` });
    await pedir({ authorization: `Bearer ${SECRETO}mal` });
    vi.stubEnv('TAREAS_SECRET', '');
    await pedir({ authorization: `Bearer ${SECRETO}` });
    expect(logs.length).toBeGreaterThan(0);
    for (const l of logs) expect(l).not.toContain(SECRETO);
  });
});
