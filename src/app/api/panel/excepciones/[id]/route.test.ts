import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const exigirDueno = vi.fn();
const resolverExcepcion = vi.fn();

vi.mock('@/auth/servidor', () => ({
  exigirDueno: () => exigirDueno(),
  NoAutorizado: class NoAutorizado extends Error {},
}));
vi.mock('@/datos/admin', () => ({ crearClienteAdmin: () => ({}) }));
vi.mock('@/telegram/procesar', () => ({ telegramTolerante: () => ({}) }));
vi.mock('@/excepciones/resolver', async (original) => ({
  ...(await original<typeof import('@/excepciones/resolver')>()),
  resolverExcepcion: (...a: unknown[]) => resolverExcepcion(...a),
}));

import { NoAutorizado } from '@/auth/servidor';
import { POST } from './route';

const A = 'a0000000-0000-4000-8000-0000000000a7';
const SOL = 'b0000000-0000-4000-8000-0000000000b7';

function peticion(cuerpo: string, cabeceras: Record<string, string> = {}) {
  return new Request(`http://localhost:3000/api/panel/excepciones/${SOL}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'http://localhost:3000', ...cabeceras },
    body: cuerpo,
  });
}
const llamar = (cuerpo: string, cabeceras?: Record<string, string>, id = SOL) =>
  POST(peticion(cuerpo, cabeceras), { params: Promise.resolve({ id }) });

beforeEach(() => {
  exigirDueno.mockReset();
  resolverExcepcion.mockReset();
  exigirDueno.mockResolvedValue({ duenoId: A });
  resolverExcepcion.mockResolvedValue({ tipo: 'ok', estado: 'aprobada_una_vez', aviso: 'fallo_envio' });
  process.env.APP_URL = 'http://localhost:3000';
});

describe('POST /api/panel/excepciones/[id]', () => {
  it('sin sesión: 401 y no resuelve nada', async () => {
    exigirDueno.mockRejectedValue(new NoAutorizado());
    const r = await llamar('{"accion":"rechazar"}');
    expect(r.status).toBe(401);
    expect(resolverExcepcion).not.toHaveBeenCalled();
  });

  it('Origin ajeno: 403 (sin Origin pasa, igual que las demás rutas protegidas: curl y el verificador)', async () => {
    expect((await llamar('{"accion":"rechazar"}', { origin: 'https://malo.example' })).status).toBe(403);
    expect((await llamar('{"accion":"rechazar"}', { origin: 'null' })).status).toBe(403);
    expect(resolverExcepcion).not.toHaveBeenCalled();
  });

  it.each([
    ['JSON roto', '{'],
    ['vacío', ''],
    ['acción desconocida', '{"accion":"pagar"}'],
    ['sin acción', '{}'],
    ['límite decimal', '{"accion":"subir_limite","nuevoLimiteCop":186000.5}'],
    ['límite negativo', '{"accion":"subir_limite","nuevoLimiteCop":-5}'],
    ['límite sobre el máximo', '{"accion":"subir_limite","nuevoLimiteCop":5000001}'],
    ['límite como texto', '{"accion":"subir_limite","nuevoLimiteCop":"186000"}'],
    ['subir sin límite', '{"accion":"subir_limite"}'],
    ['campos extra (espacio en el cuerpo)', `{"accion":"rechazar","duenoId":"${A}"}`],
    ['límite en otra acción', '{"accion":"aprobar_una_vez","nuevoLimiteCop":999}'],
  ])('cuerpo inválido (%s): 400', async (_n, cuerpo) => {
    const r = await llamar(cuerpo);
    expect(r.status).toBe(400);
    expect(resolverExcepcion).not.toHaveBeenCalled();
  });

  it('el espacio sale de la sesión, no de la URL ni del cuerpo', async () => {
    const r = await llamar('{"accion":"aprobar_una_vez"}');
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true, estado: 'aprobada_una_vez', aviso: 'fallo_envio' });
    const entrada = resolverExcepcion.mock.calls[0]?.[0] as { duenoId: string; solicitudId: string };
    expect(entrada.duenoId).toBe(A);
    expect(entrada.solicitudId).toBe(SOL);
  });

  it('la solicitud de otro espacio: 404 sin revelar si existe', async () => {
    resolverExcepcion.mockResolvedValue({ tipo: 'no_encontrada' });
    const r = await llamar('{"accion":"rechazar"}');
    expect(r.status).toBe(404);
    expect(await r.json()).toEqual({ ok: false, motivo: 'NO_ENCONTRADA' });
  });

  it('ya resuelta: 409', async () => {
    resolverExcepcion.mockResolvedValue({ tipo: 'ya_resuelta' });
    expect((await llamar('{"accion":"rechazar"}')).status).toBe(409);
  });

  it('límite inválido: 400 con el mínimo y el máximo', async () => {
    resolverExcepcion.mockResolvedValue({ tipo: 'invalido', motivo: 'LIMITE_INVALIDO', minimoCop: 186_000, maximoCop: 5_000_000 });
    const r = await llamar('{"accion":"subir_limite","nuevoLimiteCop":100}');
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual({ ok: false, motivo: 'LIMITE_INVALIDO', minimoCop: 186_000, maximoCop: 5_000_000 });
  });

  it('el pago no cabe aunque se suba el límite: 400 NO_ALCANZA con el mínimo', async () => {
    resolverExcepcion.mockResolvedValue({ tipo: 'invalido', motivo: 'NO_ALCANZA', minimoCop: 186_000 });
    const r = await llamar('{"accion":"subir_limite","nuevoLimiteCop":200000}');
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual({ ok: false, motivo: 'NO_ALCANZA', minimoCop: 186_000 });
  });

  it('acción no permitida: 400 sin cifras', async () => {
    resolverExcepcion.mockResolvedValue({ tipo: 'invalido', motivo: 'ACCION_NO_PERMITIDA' });
    const r = await llamar('{"accion":"subir_limite","nuevoLimiteCop":200000}');
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual({ ok: false, motivo: 'ACCION_NO_PERMITIDA' });
  });

  it('error inesperado: 500 sin detalles', async () => {
    resolverExcepcion.mockRejectedValue(new Error('detalle interno con datos'));
    const r = await llamar('{"accion":"rechazar"}');
    expect(r.status).toBe(500);
    expect(JSON.stringify(await r.json())).not.toContain('detalle');
  });

  it('id mal formado en la URL llega al módulo, que responde 404', async () => {
    resolverExcepcion.mockResolvedValue({ tipo: 'no_encontrada' });
    const r = await llamar('{"accion":"rechazar"}', undefined, 'no-es-uuid');
    expect(r.status).toBe(404);
  });
});
