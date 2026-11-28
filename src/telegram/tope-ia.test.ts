import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const m = vi.hoisted(() => ({ registrar: vi.fn(async () => true) }));
vi.mock('@/datos/auditoria', () => ({ registrar: m.registrar }));

const { diaColombia, esperarIa, reservarLlamadaIa, TOPE_LLAMADAS_IA_DIA } = await import('./tope-ia');

const A = { id: '11111111-1111-4111-8111-111111111111', dueno_id: '22222222-2222-4222-8222-222222222222' };
const B = { id: '33333333-3333-4333-8333-333333333333', dueno_id: '22222222-2222-4222-8222-222222222222' };

/** `uso_ia_consumir` simulada: suma 1 por (llave, día), como la función de la base. */
function armar(opc: { error?: boolean } = {}) {
  const contador = new Map<string, number>();
  const llamadasRpc: { nombre: string; args: Record<string, unknown> }[] = [];
  const db = {
    from: () => ({}),
    rpc: async (nombre: string, args: Record<string, unknown>) => {
      llamadasRpc.push({ nombre, args });
      if (opc.error) return { data: null, error: { code: 'XX000' } };
      const k = `${String(args.p_llave_id)}|${String(args.p_dia)}`;
      const n = (contador.get(k) ?? 0) + 1;
      contador.set(k, n);
      return { data: n, error: null };
    },
  };
  let ahora = new Date('2026-11-28T15:00:00Z');
  const deps = { db: db as never, ahora: () => ahora };
  return { deps, llamadasRpc, avanzar: (a: Date) => (ahora = a) };
}

beforeEach(() => vi.clearAllMocks());

describe('diaColombia', () => {
  it('usa la hora de Colombia (UTC-5)', () => {
    expect(diaColombia(new Date('2026-11-29T04:59:59Z'))).toBe('2026-11-28');
    expect(diaColombia(new Date('2026-11-29T05:00:00Z'))).toBe('2026-11-29');
    expect(diaColombia(new Date('2026-11-28T00:30:00Z'))).toBe('2026-11-27');
  });
});

describe('reservarLlamadaIa', () => {
  it('las primeras 30 llamadas pasan y la 31 no', async () => {
    const t = armar();
    for (let i = 1; i <= TOPE_LLAMADAS_IA_DIA; i++) expect(await reservarLlamadaIa(A, t.deps)).toBe(true);
    expect(await reservarLlamadaIa(A, t.deps)).toBe(false);
    expect(await reservarLlamadaIa(A, t.deps)).toBe(false);
    expect(TOPE_LLAMADAS_IA_DIA).toBe(30);
  });

  it('otra llave el mismo día sí pasa', async () => {
    const t = armar();
    for (let i = 0; i < 31; i++) await reservarLlamadaIa(A, t.deps);
    expect(await reservarLlamadaIa(B, t.deps)).toBe(true);
  });

  it('al día siguiente (hora de Colombia) vuelve a pasar', async () => {
    const t = armar();
    for (let i = 0; i < 31; i++) await reservarLlamadaIa(A, t.deps);
    t.avanzar(new Date('2026-11-29T04:00:00Z')); // todavía 28 en Colombia
    expect(await reservarLlamadaIa(A, t.deps)).toBe(false);
    t.avanzar(new Date('2026-11-29T05:00:00Z')); // ya 29
    expect(await reservarLlamadaIa(A, t.deps)).toBe(true);
  });

  it('cuenta en el servidor con la función atómica, pasando llave, dueño, día y tope', async () => {
    const t = armar();
    await reservarLlamadaIa(A, t.deps);
    expect(t.llamadasRpc).toEqual([
      { nombre: 'uso_ia_consumir', args: { p_dueno_id: A.dueno_id, p_llave_id: A.id, p_dia: '2026-11-28', p_tope: 30 } },
    ]);
  });

  it('audita ia_tope una sola vez, sin texto de la persona', async () => {
    const t = armar();
    for (let i = 0; i < 35; i++) await reservarLlamadaIa(A, t.deps);
    expect(m.registrar).toHaveBeenCalledTimes(1);
    expect(m.registrar).toHaveBeenCalledWith(
      { duenoId: A.dueno_id, llaveId: A.id, actor: 'sistema', evento: 'ia_tope', datos: { dia: '2026-11-28', tope: 30 } },
      expect.anything(),
    );
  });

  it('si el conteo falla, no se llama a la IA (falla cerrado) y no lanza', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const t = armar({ error: true });
    expect(await reservarLlamadaIa(A, t.deps)).toBe(false);
    const roto = { db: { rpc: async () => Promise.reject(new Error('red')) } as never, ahora: () => new Date() };
    expect(await reservarLlamadaIa(A, roto)).toBe(false);
  });
});

describe('esperarIa', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('devuelve el valor si llega a tiempo', async () => {
    expect(await esperarIa(Promise.resolve('x'))).toBe('x');
  });

  it('devuelve null si tarda más del límite', async () => {
    const lenta = new Promise<string>((r) => setTimeout(() => r('tarde'), 5000));
    const p = esperarIa(lenta, 4000);
    await vi.advanceTimersByTimeAsync(4000);
    expect(await p).toBeNull();
  });

  it('devuelve null si falla', async () => {
    expect(await esperarIa(Promise.reject(new Error('x')))).toBeNull();
  });
});
