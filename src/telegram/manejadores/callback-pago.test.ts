import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ContextoBot, DepsBot } from '../contexto';

vi.mock('server-only', () => ({}));

const m = vi.hoisted(() => ({ confirmarPago: vi.fn(), cancelarIntento: vi.fn() }));
vi.mock('@/pagos/confirmar', () => m);

const { manejarCallbackPago } = await import('./callback-pago');

function ctxDe(data: string | null): ContextoBot {
  const id = data?.split(':')[1] ?? null;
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

  it('prefijo desconocido o sin datos: no paga', async () => {
    const { deps, enviar } = depsDe(async () => true);
    await manejarCallbackPago(ctxDe('otro:abc'), deps);
    await manejarCallbackPago(ctxDe(null), deps);
    expect(m.confirmarPago).not.toHaveBeenCalled();
    expect(enviar).toHaveBeenCalledTimes(2);
  });
});
