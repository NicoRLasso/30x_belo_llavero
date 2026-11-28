/**
 * Fix S-167: reglas del reintento único del canje tras la PRIMERA cotización de
 * un pago que vino de excepción, con `confirmarPago` SIMULADO.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Boton } from '@/telegram/cliente';

vi.mock('server-only', () => ({}));

const m = vi.hoisted(() => ({ confirmarPago: vi.fn() }));
vi.mock('@/pagos/confirmar', () => ({
  confirmarPago: m.confirmarPago,
  sufijoDeSwap: (s: string) => s.slice(0, 8).toLowerCase(),
}));

const { confirmarEnlace } = await import('./canjear');
const { crearEnlace } = await import('./tokens');
const { AHORA, CHAT, DUENO, INTENTO, LLAVE, llaveDe, montarEscenario } = await import('./testing/escenario');

const SWAP_1 = 'abcdef01-0000-4000-8000-000000000000';
const SWAP_2 = '12345678-0000-4000-8000-000000000000';
const RECOTIZADA: Boton[][] = [[{ texto: 'Pagar', datos: `pagar:${INTENTO}:abcdef01` }]];

beforeEach(() => {
  vi.stubEnv('VERIFICACION_SIMULADA', '1');
  m.confirmarPago.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

async function preparar(intento: Record<string, unknown>) {
  const esc = montarEscenario();
  esc.db.sembrar('llaves', { ...llaveDe() });
  esc.db.sembrar('espacios', { dueno_id: DUENO, expira_en: new Date(AHORA.getTime() + 3_600_000).toISOString() });
  const fila = esc.db.filas('intentos_pago').find((f) => f.id === INTENTO);
  if (!fila) throw new Error('sin intento');
  Object.assign(fila, intento);
  const { id, token } = await crearEnlace(esc.db as never, {
    duenoId: DUENO,
    llaveId: LLAVE,
    intentoId: INTENTO,
    chatId: CHAT,
    sufijo: null,
    ahora: AHORA,
  });
  await esc.db.from('verificaciones_pago').update({ telegram_message_id: 500 }).eq('id', id);
  return { ...esc, token, fila };
}

const DE_EXCEPCION = {
  estado: 'aprobado_excepcion',
  swap_id: null,
  monto_cop: 186_000,
  decision: { tipo: 'requiere_excepcion', motivos: ['supera_tope'] },
};

/** Cada llamada a `confirmarPago` aplica el siguiente cambio al intento y, si recotiza, edita el chat con Pagar. */
function secuencia(e: Awaited<ReturnType<typeof preparar>>, cambios: Record<string, unknown>[]) {
  let n = 0;
  m.confirmarPago.mockImplementation(async (_o: unknown, _id: string, deps: { telegram: typeof e.telegram }) => {
    const c = cambios[n++] ?? {};
    Object.assign(e.fila, c);
    if ('swap_id' in c && e.fila.estado !== 'pagado') await deps.telegram.editar(CHAT, 500, 'Actualicé la cotización. Toca Pagar', RECOTIZADA);
  });
}

describe('reintento único tras la primera cotización de un pago de excepción', () => {
  it('mismo valor en pesos → segunda llamada con el sufijo nuevo, paga; el aviso "Toca Pagar" no llega al chat', async () => {
    const e = await preparar(DE_EXCEPCION);
    secuencia(e, [{ swap_id: SWAP_1, decision: { recotizado: true } }, { estado: 'pagado' }]);
    expect((await confirmarEnlace(e.token, e.deps)).estado).toBe('pagado');
    expect(m.confirmarPago).toHaveBeenCalledTimes(2);
    expect(m.confirmarPago.mock.calls[0]?.[3]).toBeNull();
    expect(m.confirmarPago.mock.calls[1]?.[3]).toBe('abcdef01');
    expect(e.telegram.editar).not.toHaveBeenCalled();
  });

  it('cambió el valor en pesos → NO reintenta: recotizado, y el aviso del chat sí se muestra', async () => {
    const e = await preparar(DE_EXCEPCION);
    secuencia(e, [{ swap_id: SWAP_1, monto_cop: 190_000 }]);
    expect((await confirmarEnlace(e.token, e.deps)).estado).toBe('recotizado');
    expect(m.confirmarPago).toHaveBeenCalledTimes(1);
    expect(e.telegram.editar).toHaveBeenCalledWith(CHAT, 500, 'Actualicé la cotización. Toca Pagar', RECOTIZADA);
  });

  it('cambió el estado (p. ej. a propuesto) → NO reintenta', async () => {
    const e = await preparar(DE_EXCEPCION);
    secuencia(e, [{ swap_id: SWAP_1, estado: 'propuesto' }]);
    expect((await confirmarEnlace(e.token, e.deps)).estado).toBe('recotizado');
    expect(m.confirmarPago).toHaveBeenCalledTimes(1);
  });

  it('la segunda llamada vuelve a recotizar → máximo un reintento: recotizado con el último sufijo', async () => {
    const e = await preparar(DE_EXCEPCION);
    secuencia(e, [{ swap_id: SWAP_1 }, { swap_id: SWAP_2 }]);
    expect((await confirmarEnlace(e.token, e.deps)).estado).toBe('recotizado');
    expect(m.confirmarPago).toHaveBeenCalledTimes(2);
    expect(e.db.filas('verificaciones_pago')[0]).toMatchObject({ sufijo: '12345678', usado_en: null, en_uso_hasta: null });
    // El aviso de la segunda recotización sí llega (con el teclado real).
    expect(e.telegram.editar).toHaveBeenCalledTimes(1);
  });

  it('si la edición retenida no se puede hacer al soltarla, se envía (como `mostrar`)', async () => {
    const e = await preparar(DE_EXCEPCION);
    e.telegram.editar.mockResolvedValue(false);
    secuencia(e, [{ swap_id: SWAP_1, monto_cop: 190_000 }]);
    await confirmarEnlace(e.token, e.deps);
    expect(e.enviados.map((x) => x.texto)).toEqual(['Actualicé la cotización. Toca Pagar']);
  });

  it('pago normal (ya tenía cotización, venció) → sin reintento: una llamada, recotizado como siempre', async () => {
    const e = await preparar({ swap_id: '77777777-7777-4777-8777-777777777777' });
    secuencia(e, [{ swap_id: SWAP_1 }]);
    expect((await confirmarEnlace(e.token, e.deps)).estado).toBe('recotizado');
    expect(m.confirmarPago).toHaveBeenCalledTimes(1);
  });

  it('primera llamada sin cambio (p. ej. aviso de saldo) → sin reintento: error', async () => {
    const e = await preparar(DE_EXCEPCION);
    secuencia(e, [{}]);
    expect((await confirmarEnlace(e.token, e.deps)).estado).toBe('error');
    expect(m.confirmarPago).toHaveBeenCalledTimes(1);
  });
});
