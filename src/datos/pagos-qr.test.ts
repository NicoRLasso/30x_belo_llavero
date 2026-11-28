import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const { ErrorPagosQr, qrYaPagado } = await import('./pagos-qr');

function fakeDb(respuesta: { data: unknown[] | null; error: { code?: string } | null }) {
  const filtros: [string, string][] = [];
  const cadena = {
    select: () => cadena,
    eq: (col: string, val: string) => {
      filtros.push([col, val]);
      return cadena;
    },
    limit: async () => respuesta,
  };
  const from = vi.fn(() => cadena);
  return { db: { from } as never, from, filtros };
}

describe('qrYaPagado', () => {
  it('consulta belo_pagos por llave y trxid y es true si hay fila', async () => {
    const { db, from, filtros } = fakeDb({ data: [{ id: 'x' }], error: null });
    await expect(qrYaPagado(db, 'llave-1', 'TRX1')).resolves.toBe(true);
    expect(from).toHaveBeenCalledWith('belo_pagos');
    expect(filtros).toEqual([
      ['llave_id', 'llave-1'],
      ['qr_trxid', 'TRX1'],
    ]);
  });

  it('es false si no hay filas', async () => {
    const { db } = fakeDb({ data: [], error: null });
    await expect(qrYaPagado(db, 'llave-1', 'TRX1')).resolves.toBe(false);
  });

  it('un error de base lanza solo el código, sin datos', async () => {
    const { db } = fakeDb({ data: null, error: { code: '57P01' } });
    const e = await qrYaPagado(db, 'llave-1', 'TRX-SECRETO').catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ErrorPagosQr);
    expect(e instanceof ErrorPagosQr && e.codigo).toBe('57P01');
    expect(String(e)).not.toContain('TRX-SECRETO');
  });
});
