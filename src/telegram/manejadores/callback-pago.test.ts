import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ContextoBot, DepsBot } from '../contexto';

vi.mock('server-only', () => ({}));

const m = vi.hoisted(() => ({ confirmarPago: vi.fn(), cancelarIntento: vi.fn() }));
vi.mock('@/pagos/confirmar', () => m);

// S-166: espía de la emisión que, por defecto, corre la real.
const v = vi.hoisted(() => ({ emitirEnlace: vi.fn() }));
vi.mock('@/verificacion/emitir', async (original) => {
  const real = await original<typeof import('@/verificacion/emitir')>();
  v.emitirEnlace.mockImplementation(real.emitirEnlace);
  return { ...real, emitirEnlace: v.emitirEnlace };
});

// S-166: los casos de siempre describen el interruptor apagado, aunque el
// shell traiga VERIFICACION_SIMULADA=1. Los casos nuevos lo fijan ellos.
beforeEach(() => {
  vi.stubEnv('VERIFICACION_SIMULADA', '');
});
afterEach(() => {
  vi.unstubAllEnvs();
});

const { manejarCallbackPago } = await import('./callback-pago');

function ctxDe(data: string | null): ContextoBot {
  const id = data === null ? null : data.slice(data.indexOf(':') + 1);
  return {
    chatId: 1,
    callback: data === null ? null : { id: 'cb', data },
    datosCallback: id,
  } as unknown as ContextoBot;
}

function depsDe(responder: () => Promise<boolean>) {
  const enviar = vi.fn(async () => ({ messageId: 1 }));
  const deps = {
    telegram: { enviar, editar: vi.fn(), responderCallback: vi.fn(responder) },
  } as unknown as DepsBot;
  return { deps, enviar };
}

beforeEach(() => vi.clearAllMocks());

describe('manejarCallbackPago', () => {
  it('responde el callback primero y luego confirma', async () => {
    const { deps } = depsDe(async () => true);
    await manejarCallbackPago(ctxDe('pagar:abc'), deps);
    expect(deps.telegram.responderCallback).toHaveBeenCalledWith('cb');
    expect(m.confirmarPago).toHaveBeenCalledWith(expect.anything(), 'abc', deps);
    expect(m.cancelarIntento).not.toHaveBeenCalled();
  });

  it('si responderCallback falla, el flujo sigue', async () => {
    const { deps } = depsDe(async () => false);
    await manejarCallbackPago(ctxDe('pagar:abc'), deps);
    expect(m.confirmarPago).toHaveBeenCalledOnce();
  });

  it('cancelar: va a cancelarIntento', async () => {
    const { deps } = depsDe(async () => true);
    await manejarCallbackPago(ctxDe('cancelar:abc'), deps);
    expect(m.cancelarIntento).toHaveBeenCalledWith(expect.anything(), 'abc', deps);
    expect(m.confirmarPago).not.toHaveBeenCalled();
  });

  it('pagar con sufijo de cotización: lo pasa aparte; formato malo no paga', async () => {
    const { deps, enviar } = depsDe(async () => true);
    await manejarCallbackPago(ctxDe('pagar:abc:0a1b2c3d'), deps);
    expect(m.confirmarPago).toHaveBeenCalledWith(expect.anything(), 'abc', deps, '0a1b2c3d');
    m.confirmarPago.mockClear();
    await manejarCallbackPago(ctxDe('pagar:abc:XYZ'), deps);
    await manejarCallbackPago(ctxDe('pagar:abc:0a1b2c3d:extra'), deps);
    expect(m.confirmarPago).not.toHaveBeenCalled();
    expect(enviar).toHaveBeenCalledTimes(2);
  });

  it('prefijo desconocido o sin datos: no paga', async () => {
    const { deps, enviar } = depsDe(async () => true);
    await manejarCallbackPago(ctxDe('otro:abc'), deps);
    await manejarCallbackPago(ctxDe(null), deps);
    expect(m.confirmarPago).not.toHaveBeenCalled();
    expect(enviar).toHaveBeenCalledTimes(2);
  });
});

// --- S-166: interruptor VERIFICACION_SIMULADA ---------------------------------

const ESC = await import('@/verificacion/testing/escenario');
const { hashDeToken } = await import('@/verificacion/tokens');

describe('S-166 interruptor apagado: Pagar confirma como hoy', () => {
  it.each([
    ['sin definir', undefined],
    ['vacía', ''],
    ['0', '0'],
    ['true', 'true'],
    ['yes', 'yes'],
  ])('VERIFICACION_SIMULADA %s: mismos argumentos que hoy y sin enlace', async (_n, valor) => {
    vi.stubEnv('VERIFICACION_SIMULADA', valor);
    const { deps } = depsDe(async () => true);
    const ctx = ctxDe('pagar:abc');
    await manejarCallbackPago(ctx, deps);
    expect(m.confirmarPago).toHaveBeenCalledWith(ctx, 'abc', deps);
    expect(m.confirmarPago.mock.calls[0]).toHaveLength(3);
    const ctx2 = ctxDe('pagar:abc:0a1b2c3d');
    await manejarCallbackPago(ctx2, deps);
    expect(m.confirmarPago).toHaveBeenLastCalledWith(ctx2, 'abc', deps, '0a1b2c3d');
    expect(m.confirmarPago.mock.calls[1]).toHaveLength(4);
    expect(v.emitirEnlace).not.toHaveBeenCalled();
  });

  it('con la base en memoria: ninguna escritura en verificaciones_pago', async () => {
    vi.stubEnv('VERIFICACION_SIMULADA', '0');
    const { db, deps, ctxDe: ctxEsc } = ESC.montarEscenario();
    await manejarCallbackPago(ctxEsc(`pagar:${ESC.INTENTO}`), deps);
    await manejarCallbackPago(ctxEsc(`pagar:${ESC.INTENTO}:0a1b2c3d`), deps);
    expect(m.confirmarPago).toHaveBeenCalledTimes(2);
    expect(db.escrituras.filter((e) => e.tabla === 'verificaciones_pago')).toEqual([]);
    expect(ESC.verificaciones(db)).toEqual([]);
  });
});

describe('S-166 interruptor encendido: Pagar emite un enlace y no paga', () => {
  beforeEach(() => {
    vi.stubEnv('VERIFICACION_SIMULADA', '1');
    vi.stubEnv('APP_URL', 'https://belo-llavero.example');
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  function montar(opc?: Parameters<typeof ESC.montarEscenario>[0]) {
    const esc = ESC.montarEscenario(opc);
    const ejecutar = vi.fn();
    const cotizar = vi.fn();
    // `belo` no es parte de DepsBot; confirmar lo leería del mismo objeto.
    const deps = { ...esc.deps, belo: { pagos: { ejecutar }, swaps: { cotizar } } } as DepsBot;
    return { ...esc, deps, ejecutar };
  }

  it.each([
    ['sin sufijo', `pagar:${ESC.INTENTO}`, null],
    ['con sufijo', `pagar:${ESC.INTENTO}:0a1b2c3d`, '0a1b2c3d'],
  ])('%s: 0 pagos, una fila y un mensaje con el botón URL', async (_n, datos, sufijo) => {
    const { db, deps, ejecutar, enviados, ctxDe: ctxEsc } = montar();
    const ctx = ctxEsc(datos);
    await manejarCallbackPago(ctx, deps);
    expect(m.confirmarPago).not.toHaveBeenCalled();
    expect(ejecutar).not.toHaveBeenCalled();
    expect(v.emitirEnlace).toHaveBeenCalledWith(ctx, ESC.INTENTO, deps, sufijo);
    const filas = ESC.verificaciones(db);
    expect(filas).toHaveLength(1);
    expect(filas[0]?.token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(filas[0]?.sufijo).toBe(sufijo);
    expect(filas[0]?.expira_en).toBe(new Date(ESC.AHORA.getTime() + 600_000).toISOString());
    expect(deps.telegram.responderCallback).toHaveBeenCalledWith('cb');
    const boton = enviados.at(-1)?.botones?.[0]?.[0];
    expect(boton?.texto).toBe('Confirmar que soy yo');
    const url = boton?.url ?? '';
    expect(url).toMatch(/^https:\/\/[^/]+\/verificar#[A-Za-z0-9_-]{43}$/);
    expect(hashDeToken(url.slice(url.indexOf('#') + 1))).toBe(filas[0]?.token_hash);
  });

  it('la excepción aprobada (mismo prefijo pagar:) también pasa por el enlace', async () => {
    const { db, deps, ejecutar, ctxDe: ctxEsc } = montar({ estado: 'aprobado_excepcion' });
    await manejarCallbackPago(ctxEsc(`pagar:${ESC.INTENTO}`), deps);
    expect(m.confirmarPago).not.toHaveBeenCalled();
    expect(ejecutar).not.toHaveBeenCalled();
    expect(ESC.verificaciones(db)).toHaveLength(1);
  });

  it('el sufijo malo sigue siendo botón inválido: ni enlace ni pago', async () => {
    const { db, deps, enviados, ctxDe: ctxEsc } = montar();
    await manejarCallbackPago(ctxEsc(`pagar:${ESC.INTENTO}:XYZ`), deps);
    await manejarCallbackPago(ctxEsc(`pagar:${ESC.INTENTO}:0a1b2c3d:extra`), deps);
    expect(v.emitirEnlace).not.toHaveBeenCalled();
    expect(m.confirmarPago).not.toHaveBeenCalled();
    expect(ESC.verificaciones(db)).toEqual([]);
    expect(enviados).toHaveLength(2);
  });

  it('cancelar: no cambia', async () => {
    const { deps, ctxDe: ctxEsc } = montar();
    const ctx = ctxEsc(`cancelar:${ESC.INTENTO}`);
    await manejarCallbackPago(ctx, deps);
    expect(m.cancelarIntento).toHaveBeenCalledWith(ctx, ESC.INTENTO, deps);
    expect(v.emitirEnlace).not.toHaveBeenCalled();
  });
});

describe('S-166 importar sin APP_URL ni VERIFICACION_SIMULADA', () => {
  it('la importación no lanza y confirmarPago recibe exactamente los argumentos de hoy', async () => {
    vi.stubEnv('APP_URL', undefined);
    vi.stubEnv('VERIFICACION_SIMULADA', undefined);
    expect(process.env.APP_URL).toBeUndefined();
    expect(process.env.VERIFICACION_SIMULADA).toBeUndefined();
    vi.resetModules();
    const modulo = await import('./callback-pago');
    const { deps } = depsDe(async () => true);
    const ctx = ctxDe('pagar:abc');
    await modulo.manejarCallbackPago(ctx, deps);
    expect(m.confirmarPago).toHaveBeenCalledWith(ctx, 'abc', deps);
    expect(m.confirmarPago.mock.calls[0]).toEqual([ctx, 'abc', deps]);
    const ctx2 = ctxDe('pagar:abc:0a1b2c3d');
    await modulo.manejarCallbackPago(ctx2, deps);
    expect(m.confirmarPago.mock.calls[1]).toEqual([ctx2, 'abc', deps, '0a1b2c3d']);
  });
});
