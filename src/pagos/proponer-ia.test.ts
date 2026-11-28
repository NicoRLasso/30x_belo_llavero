/** S-124: aviso cuando lo que dice la persona no coincide con el QR. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { calcularConversion } from '@/belo/calculo';
import type { Swap } from '@/belo/gateway';
import type { Llave } from '@/datos/llaves';
import type { EstadoLlave } from '@/dominio/tipos';
import type { TelegramTolerante } from '@/telegram/contexto';

vi.mock('server-only', () => ({}));

const m = vi.hoisted(() => ({
  estadoLlave: vi.fn(),
  registrar: vi.fn(async () => true),
  obtenerBelo: vi.fn(),
  filas: 0,
}));

vi.mock('@/belo', () => ({ obtenerBelo: m.obtenerBelo }));
vi.mock('@/datos/pagos-qr', () => ({ qrYaPagado: async () => false, ErrorPagosQr: class extends Error {} }));
vi.mock('@/datos/auditoria', () => ({ registrar: m.registrar }));
vi.mock('@/telegram/conversacion', () => ({ conversaciones: () => ({ fijar: vi.fn(), borrar: vi.fn() }) }));
vi.mock('@/datos/llaves', async (original) => ({
  ...(await original<typeof import('@/datos/llaves')>()),
  estadoDeLlave: m.estadoLlave,
}));
vi.mock('@/datos/intentos', () => ({
  nombreDeDueno: async () => 'Camilo',
  crearIntento: async () => ({ id: `00000000-0000-4000-8000-${String(++m.filas).padStart(12, '0')}` }),
  actualizarIntento: async () => null,
  cancelarPendientes: async () => [],
}));

const { proponerDesdeCadena } = await import('./proponer');

const GLORIA: Llave = {
  id: '11111111-1111-4111-8111-111111111111',
  dueno_id: '22222222-2222-4222-8222-222222222222',
  nombre: 'Gloria',
  relacion: 'madre',
  ciudad: 'Pereira',
  estado: 'activa',
  telegram_chat_id: 990000001,
  periodo: 'mensual',
  cupo_cop: 800_000,
  tope_pago_cop: 150_000,
  categorias: ['mercado', 'salud', 'servicios'],
  max_pagos_dia: 5,
  nota_estado: null,
  creado_en: '2026-11-28T00:00:00Z',
};
const ESTADO: EstadoLlave = { estado: 'activa', gastadoPeriodoCop: 372_000, pagosHoy: 0, comerciosPagados: ['DEMO0000001'] };
const LINEA_OJO =
  'Ojo: dices que pagas mercado, pero este QR es de Licorera La 30 (Licores). Revisa antes de seguir.';

const qrDemo = (n: string) => readFileSync(join(__dirname, '../../public/qr-demo', `${n}.txt`), 'utf8');

type Comparar = (p: { texto: string; comercio: string; categoriaQr: string }) => Promise<unknown>;

function montar(comparar: Comparar | null, opc: { rpcRespuesta?: string } = {}) {
  const enviados: string[] = [];
  const telegram: TelegramTolerante = {
    enviar: async (_c, t) => (enviados.push(t), { messageId: 1 }),
    editar: async () => true,
    responderCallback: async () => true,
  };
  const cotizar = vi.fn(async ({ duenoId, llaveId, montoCop }: { duenoId: string; llaveId: string; montoCop: number }) => {
    const c = calcularConversion(montoCop, 3630.89, 0.01);
    const ahora = new Date('2026-11-28T15:00:00Z');
    return {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-000000000001',
      duenoId,
      llaveId,
      montoCop,
      usdcMicro: c.usdcMicro,
      tasaReferencia: 3630.89,
      tasaAplicada: c.tasaAplicada,
      spread: 0.01,
      fuenteTasa: 'prueba',
      creadoEn: ahora.toISOString(),
      venceEn: new Date(ahora.getTime() + 40_000).toISOString(),
      estado: 'cotizado',
    } satisfies Swap;
  });
  const rpc = vi.fn(async () => ({ data: opc.rpcRespuesta ?? 'OK', error: null }));
  const cmp = vi.fn(comparar ?? (async () => null));
  const deps = {
    telegram,
    ahora: () => new Date('2026-11-28T15:00:00Z'),
    db: { rpc, from: () => ({}) } as never,
    belo: { swaps: { cotizar } },
    ...(comparar ? { ia: { compararConQr: cmp as never } } : {}),
  };
  const proponer = (qr: string, textoPersona: string | null) =>
    proponerDesdeCadena({ chatId: 990000001, llave: GLORIA, cadena: qr, textoPersona }, deps);
  return { enviados, cotizar, rpc, cmp, proponer };
}

beforeEach(() => {
  m.filas = 0;
  vi.clearAllMocks();
  m.estadoLlave.mockResolvedValue(ESTADO);
});
afterEach(() => vi.useRealTimers());

describe('aviso de no coincidencia', () => {
  it('licorera + "pago el mercado" con coincide "no": línea Ojo al principio y la decisión no cambia', async () => {
    const t = montar(async () => ({ coincide: 'no', categoriaMencionada: 'mercado' }));
    const r = await t.proponer(qrDemo('licorera'), 'pago el mercado');
    expect(r.tipo).toBe('requiere_excepcion');
    const msg = t.enviados[0] ?? '';
    expect(msg.split('\n')[0]).toBe(LINEA_OJO);
    expect(msg).toContain('Tu llave no permite pagos en Licores.');
    expect(t.cotizar).not.toHaveBeenCalled();
    expect(m.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ evento: 'ia_aviso_no_coincide', actor: 'ia' }),
      expect.anything(),
    );
    // La auditoría no lleva el texto de la persona.
    expect(JSON.stringify(m.registrar.mock.calls)).not.toContain('pago el mercado');
    // Decisión registrada: sigue siendo por la categoría del QR (MCC).
    expect(JSON.stringify(m.registrar.mock.calls)).toContain('categoria_no_permitida');
  });

  it('don-jose + "la tienda" con coincide "si": sin línea extra y propuesta normal', async () => {
    const t = montar(async () => ({ coincide: 'si', categoriaMencionada: 'mercado' }));
    const r = await t.proponer(qrDemo('don-jose'), 'la tienda');
    expect(r.tipo).toBe('propuesto');
    expect(t.enviados[0]).not.toContain('Ojo');
    expect(t.enviados[0]?.startsWith('Comercio: Tienda Don Jose')).toBe(true);
    expect(m.registrar).not.toHaveBeenCalledWith(expect.objectContaining({ evento: 'ia_aviso_no_coincide' }), expect.anything());
  });

  it.each([['no_se_sabe'], [null]])('resultado %s: sin línea extra', async (coincide) => {
    const t = montar(async () => (coincide ? { coincide, categoriaMencionada: null } : null));
    await t.proponer(qrDemo('licorera'), 'pago');
    expect(t.enviados[0]).not.toContain('Ojo');
  });

  it('comparador que tarda 5 s: mensaje sin línea, en menos de 5 s', async () => {
    vi.useFakeTimers();
    const t = montar(() => new Promise((r) => setTimeout(() => r({ coincide: 'no', categoriaMencionada: 'mercado' }), 5000)));
    const inicio = Date.now();
    const p = t.proponer(qrDemo('licorera'), 'pago el mercado');
    await vi.advanceTimersByTimeAsync(4000);
    await p;
    expect(Date.now() - inicio).toBeLessThan(5000);
    expect(t.enviados[0]).toBeDefined();
    expect(t.enviados[0]).not.toContain('Ojo');
  });

  it('comparador que lanza: mensaje normal', async () => {
    const t = montar(async () => {
      throw new Error('boom');
    });
    await t.proponer(qrDemo('licorera'), 'pago el mercado');
    expect(t.enviados[0]).not.toContain('Ojo');
  });

  it('sin texto de la persona o sin IA: no se llama al comparador ni al contador', async () => {
    const sinTexto = montar(async () => ({ coincide: 'no', categoriaMencionada: 'mercado' }));
    await sinTexto.proponer(qrDemo('licorera'), null);
    await sinTexto.proponer(qrDemo('licorera'), '   ');
    expect(sinTexto.cmp).not.toHaveBeenCalled();
    expect(sinTexto.rpc).not.toHaveBeenCalled();

    const sinIa = montar(null);
    await sinIa.proponer(qrDemo('licorera'), 'pago el mercado');
    expect(sinIa.cmp).not.toHaveBeenCalled();
    expect(sinIa.rpc).not.toHaveBeenCalled();
  });

  it('tope agotado: no se llama al comparador y el aviso se omite', async () => {
    const t = montar(async () => ({ coincide: 'no', categoriaMencionada: 'mercado' }), { rpcRespuesta: 'TOPE_LLAVE' });
    await t.proponer(qrDemo('licorera'), 'pago el mercado');
    expect(t.cmp).not.toHaveBeenCalled();
    expect(t.enviados[0]).not.toContain('Ojo');
  });

  it('al comparador solo llegan el texto, el nombre del comercio y la categoría del QR', async () => {
    const t = montar(async () => ({ coincide: 'si', categoriaMencionada: null }));
    await t.proponer(qrDemo('licorera'), 'pago el mercado');
    expect(t.cmp).toHaveBeenCalledWith({
      texto: 'pago el mercado',
      comercio: 'LICORERA LA 30',
      categoriaQr: 'licores',
    });
  });
});
