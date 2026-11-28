import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const m = vi.hoisted(() => ({ registrar: vi.fn(async () => true) }));
vi.mock('@/datos/auditoria', () => ({ registrar: m.registrar }));

const { diaColombia, esperarIa, reservarLlamadaIa, TOPE_LLAMADAS_IA_DIA, TOPE_IA_DUENO_DIA, TOPE_IA_GLOBAL_DIA } = await import('./tope-ia');

const A = { id: '11111111-1111-4111-8111-111111111111', dueno_id: '22222222-2222-4222-8222-222222222222' };
const B = { id: '33333333-3333-4333-8333-333333333333', dueno_id: '22222222-2222-4222-8222-222222222222' };

/**
 * `uso_ia_consumir_v2` simulada, como la función de la base: topes global, dueño
 * y llave en ese orden; solo con `'OK'` suma. `auditorias` es lo ya registrado
 * (lo que lee la comprobación de "una sola vez").
 */
function armar(opc: { error?: boolean; fija?: string; auditorias?: unknown[] } = {}) {
  const porLlave = new Map<string, number>();
  const porDueno = new Map<string, number>();
  let global = 0;
  const llamadasRpc: { nombre: string; args: Record<string, unknown> }[] = [];
  const db = {
    from: () => {
      const q = {
        select: () => q,
        eq: () => q,
        order: () => q,
        limit: async () => ({ data: opc.auditorias ?? [], error: null }),
      };
      return q;
    },
    rpc: async (nombre: string, args: Record<string, unknown>) => {
      llamadasRpc.push({ nombre, args });
      if (opc.error) return { data: null, error: { code: 'XX000' } };
      if (opc.fija) return { data: opc.fija, error: null };
      const dia = String(args.p_dia);
      const kl = `${String(args.p_llave_id)}|${dia}`;
      const kd = `${String(args.p_dueno_id)}|${dia}`;
      if (global >= Number(args.p_tope_global)) return { data: 'TOPE_GLOBAL', error: null };
      if ((porDueno.get(kd) ?? 0) >= Number(args.p_tope_dueno)) return { data: 'TOPE_DUENO', error: null };
      if ((porLlave.get(kl) ?? 0) >= Number(args.p_tope_llave)) return { data: 'TOPE_LLAVE', error: null };
      global++;
      porDueno.set(kd, (porDueno.get(kd) ?? 0) + 1);
      porLlave.set(kl, (porLlave.get(kl) ?? 0) + 1);
      return { data: 'OK', error: null };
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
  it('constantes de los topes', () => {
    expect([TOPE_LLAMADAS_IA_DIA, TOPE_IA_DUENO_DIA, TOPE_IA_GLOBAL_DIA]).toEqual([30, 100, 2000]);
  });

  it("'OK' devuelve true y no audita", async () => {
    const t = armar({ fija: 'OK' });
    expect(await reservarLlamadaIa(A, t.deps)).toBe(true);
    expect(m.registrar).not.toHaveBeenCalled();
  });

  it.each([
    ['TOPE_LLAVE', 'llave'],
    ['TOPE_DUENO', 'dueno'],
    ['TOPE_GLOBAL', 'global'],
  ])("'%s' devuelve false y audita ia_tope con cual=%s", async (resultado, cual) => {
    const t = armar({ fija: resultado });
    expect(await reservarLlamadaIa(A, t.deps)).toBe(false);
    expect(m.registrar).toHaveBeenCalledTimes(1);
    expect(m.registrar).toHaveBeenCalledWith(
      { duenoId: A.dueno_id, llaveId: A.id, actor: 'sistema', evento: 'ia_tope', datos: { dia: '2026-11-28', cual } },
      expect.anything(),
    );
  });

  it('no repite la auditoría si hoy ya hay una del mismo tope', async () => {
    const t = armar({ fija: 'TOPE_DUENO', auditorias: [{ datos: { dia: '2026-11-28', cual: 'dueno' } }] });
    expect(await reservarLlamadaIa(A, t.deps)).toBe(false);
    expect(m.registrar).not.toHaveBeenCalled();
  });

  it('una auditoría de otro día o de otro tope no cuenta como "ya hecha"', async () => {
    const t = armar({
      fija: 'TOPE_DUENO',
      auditorias: [{ datos: { dia: '2026-11-27', cual: 'dueno' } }, { datos: { dia: '2026-11-28', cual: 'llave' } }],
    });
    await reservarLlamadaIa(A, t.deps);
    expect(m.registrar).toHaveBeenCalledTimes(1);
  });

  it('si la comprobación de la auditoría falla, audita igual y no lanza', async () => {
    const t = armar({ fija: 'TOPE_LLAVE' });
    (t.deps.db as unknown as { from: () => never }).from = () => {
      throw new Error('sin from');
    };
    expect(await reservarLlamadaIa(A, t.deps)).toBe(false);
    expect(m.registrar).toHaveBeenCalledTimes(1);
  });

  it('las primeras 30 llamadas de una llave pasan y la 31 da false (TOPE_LLAVE)', async () => {
    const t = armar();
    for (let i = 1; i <= TOPE_LLAMADAS_IA_DIA; i++) expect(await reservarLlamadaIa(A, t.deps)).toBe(true);
    expect(await reservarLlamadaIa(A, t.deps)).toBe(false);
    expect(await reservarLlamadaIa(A, t.deps)).toBe(false);
  });

  it('otra llave el mismo día sí pasa mientras el dueño no llegue a su tope', async () => {
    const t = armar();
    for (let i = 0; i < 31; i++) await reservarLlamadaIa(A, t.deps);
    expect(await reservarLlamadaIa(B, t.deps)).toBe(true);
  });

  it('el tope del dueño (100) corta aunque cada llave esté por debajo del suyo', async () => {
    const t = armar();
    const llaves = [A, B, { ...A, id: 'l3' }, { ...A, id: 'l4' }];
    let ok = 0;
    for (let i = 0; i < 101; i++) if (await reservarLlamadaIa(llaves[i % 4] as typeof A, t.deps)) ok++;
    expect(ok).toBe(100);
  });

  it('al día siguiente (hora de Colombia) vuelve a pasar', async () => {
    const t = armar();
    for (let i = 0; i < 31; i++) await reservarLlamadaIa(A, t.deps);
    t.avanzar(new Date('2026-11-29T04:00:00Z')); // todavía 28 en Colombia
    expect(await reservarLlamadaIa(A, t.deps)).toBe(false);
    t.avanzar(new Date('2026-11-29T05:00:00Z')); // ya 29
    expect(await reservarLlamadaIa(A, t.deps)).toBe(true);
  });

  it('cuenta en el servidor con la función atómica, pasando llave, dueño, día y los tres topes', async () => {
    const t = armar();
    await reservarLlamadaIa(A, t.deps);
    expect(t.llamadasRpc).toEqual([
      {
        nombre: 'uso_ia_consumir_v2',
        args: {
          p_dueno_id: A.dueno_id,
          p_llave_id: A.id,
          p_dia: '2026-11-28',
          p_tope_llave: 30,
          p_tope_dueno: 100,
          p_tope_global: 2000,
        },
      },
    ]);
  });

  it('si el conteo falla o responde algo inesperado, no se llama a la IA (falla cerrado) y no lanza', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const t = armar({ error: true });
    expect(await reservarLlamadaIa(A, t.deps)).toBe(false);
    const roto = { db: { rpc: async () => Promise.reject(new Error('red')) } as never, ahora: () => new Date() };
    expect(await reservarLlamadaIa(A, roto)).toBe(false);
    expect(await reservarLlamadaIa(A, armar({ fija: 'QUIZAS' }).deps)).toBe(false);
    expect(m.registrar).not.toHaveBeenCalled();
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
