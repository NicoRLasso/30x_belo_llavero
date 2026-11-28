import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Llave } from '@/datos/llaves';
import { INTENCIONES } from '@/ia/esquemas';
import type { ContextoBot, DepsBot } from './contexto';

vi.mock('server-only', () => ({}));

const m = vi.hoisted(() => ({
  responderCupo: vi.fn(async () => undefined),
  responderPagos: vi.fn(async () => undefined),
  responderAyuda: vi.fn(async () => undefined),
  enviarMenu: vi.fn(async () => undefined),
  iniciarPermiso: vi.fn(async () => undefined),
  confirmarPago: vi.fn(),
  cancelarIntento: vi.fn(),
  ejecutarPago: vi.fn(),
  nombreDeDueno: vi.fn(async () => 'Camilo'),
}));

vi.mock('./menu', () => ({
  responderCupo: m.responderCupo,
  responderPagos: m.responderPagos,
  responderAyuda: m.responderAyuda,
  enviarMenu: m.enviarMenu,
}));
vi.mock('./manejadores/callback-permiso', () => ({ iniciarPermiso: m.iniciarPermiso }));
vi.mock('@/pagos/confirmar', () => ({ confirmarPago: m.confirmarPago, cancelarIntento: m.cancelarIntento }));
vi.mock('@/belo', () => ({ obtenerBelo: () => ({ pagos: { ejecutar: m.ejecutarPago } }) }));
vi.mock('@/datos/intentos', () => ({ nombreDeDueno: m.nombreDeDueno }));

const { despachar, textoFueraDeAlcance, TEXTO_PERMISO_SIN_QR, TEXTO_QUIERE_PAGAR, VENTANA_INTENTO_MS } = await import(
  './despachador'
);

const AHORA = new Date('2026-11-28T15:00:00Z');
const INTENTO_ID = '44444444-4444-4444-8444-444444444444';
const LLAVE = {
  id: '11111111-1111-4111-8111-111111111111',
  dueno_id: '22222222-2222-4222-8222-222222222222',
  nombre: 'Gloria',
  telegram_chat_id: 990000001,
} as Llave;

interface Consulta {
  tabla: string;
  filtros: Record<string, unknown>;
  desde?: string;
}

/** Base falsa de solo lectura: devuelve `intentos` si hay, y falla ante cualquier escritura. */
function armar(intentos: { id: string }[]) {
  const consultas: Consulta[] = [];
  const escrituras: string[] = [];
  const enviar = vi.fn(async () => ({ messageId: 1 }));
  const db = {
    from(tabla: string) {
      const c: Consulta = { tabla, filtros: {} };
      consultas.push(c);
      const b: Record<string, unknown> = {
        select: () => b,
        eq: (col: string, v: unknown) => ((c.filtros[col] = v), b),
        gte: (_col: string, v: string) => ((c.desde = v), b),
        order: () => b,
        limit: () => b,
        then: (ok: (r: unknown) => unknown) => Promise.resolve({ data: intentos, error: null }).then(ok),
      };
      for (const w of ['insert', 'update', 'upsert', 'delete']) b[w] = () => (escrituras.push(`${tabla}.${w}`), b);
      return b;
    },
    rpc: (nombre: string) => (escrituras.push(`rpc.${nombre}`), Promise.resolve({ data: null, error: null })),
  };
  const deps = { telegram: { enviar, editar: vi.fn(), responderCallback: vi.fn() }, ahora: () => AHORA, db } as unknown as DepsBot;
  return { deps, consultas, escrituras, enviar };
}

const ctx = { chatId: 990000001, llave: LLAVE, texto: 'x', callback: null } as unknown as ContextoBot;

beforeEach(() => vi.clearAllMocks());

describe('despachar: tabla intención -> función', () => {
  it('consultar_cupo -> responderCupo', async () => {
    const { deps } = armar([]);
    await despachar(ctx, 'consultar_cupo', deps);
    expect(m.responderCupo).toHaveBeenCalledWith(ctx, deps);
  });

  it('ver_pagos -> responderPagos', async () => {
    const { deps } = armar([]);
    await despachar(ctx, 'ver_pagos', deps);
    expect(m.responderPagos).toHaveBeenCalledWith(ctx, deps);
  });

  it('ayuda -> responderAyuda', async () => {
    const { deps } = armar([]);
    await despachar(ctx, 'ayuda', deps);
    expect(m.responderAyuda).toHaveBeenCalledWith(ctx, deps);
  });

  it('quiere_pagar -> plantilla fija', async () => {
    const { deps, enviar } = armar([]);
    await despachar(ctx, 'quiere_pagar', deps);
    expect(enviar).toHaveBeenCalledWith(ctx.chatId, TEXTO_QUIERE_PAGAR);
    expect(TEXTO_QUIERE_PAGAR).toBe('Para pagar, mándame la foto del QR del comercio o pega su código.');
  });

  it('fuera_de_alcance -> plantilla con el dueño y menú', async () => {
    const { deps } = armar([]);
    await despachar(ctx, 'fuera_de_alcance', deps);
    expect(m.enviarMenu).toHaveBeenCalledWith(ctx, deps, textoFueraDeAlcance('Camilo'));
    expect(textoFueraDeAlcance('Camilo')).toBe(
      'Con eso no puedo ayudarte. Las reglas de tu llave solo las cambia Camilo desde su app.',
    );
  });

  it('pedir_excepcion con un intento bloqueado reciente -> iniciarPermiso con ese intento', async () => {
    const { deps, consultas, enviar } = armar([{ id: INTENTO_ID }]);
    await despachar(ctx, 'pedir_excepcion', deps);
    expect(m.iniciarPermiso).toHaveBeenCalledWith(ctx, INTENTO_ID, deps);
    expect(enviar).not.toHaveBeenCalled();
    // Solo intentos de la llave del chat, bloqueados, de los últimos 15 minutos.
    expect(consultas[0]).toMatchObject({
      tabla: 'intentos_pago',
      filtros: { llave_id: LLAVE.id, estado: 'bloqueado' },
      desde: new Date(AHORA.getTime() - VENTANA_INTENTO_MS).toISOString(),
    });
    expect(VENTANA_INTENTO_MS).toBe(15 * 60_000);
  });

  it('pedir_excepcion sin intento bloqueado reciente -> pide la foto del QR', async () => {
    const { deps, enviar } = armar([]);
    await despachar(ctx, 'pedir_excepcion', deps);
    expect(m.iniciarPermiso).not.toHaveBeenCalled();
    expect(enviar).toHaveBeenCalledWith(ctx.chatId, TEXTO_PERMISO_SIN_QR);
  });

  it('sin llave no hace nada', async () => {
    const { deps, enviar } = armar([]);
    await despachar({ ...ctx, llave: null } as ContextoBot, 'consultar_cupo', deps);
    expect(enviar).not.toHaveBeenCalled();
    expect(m.responderCupo).not.toHaveBeenCalled();
  });
});

describe('despachar: la IA nunca paga ni cambia reglas', () => {
  it.each(INTENCIONES)('%s: 0 llamadas a confirmarPago, a pagos.ejecutar y 0 escrituras de reglas', async (intencion) => {
    const { deps, escrituras } = armar([{ id: INTENTO_ID }]);
    await despachar(ctx, intencion, deps);
    expect(m.confirmarPago).not.toHaveBeenCalled();
    expect(m.cancelarIntento).not.toHaveBeenCalled();
    expect(m.ejecutarPago).not.toHaveBeenCalled();
    expect(escrituras).toEqual([]);
  });

  it('el despachador no importa ni nombra el pago, la ejecución ni la escritura de reglas', () => {
    const fuente = readFileSync(join(__dirname, 'despachador.ts'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const importes = fuente.match(/from '[^']+'/g) ?? [];
    expect(importes.join('\n')).not.toMatch(/pagos|belo|panel|excepciones|resolver|reglas/);
    expect(fuente).not.toMatch(/confirmarPago|ejecutar\(|resolver\(|\.update\(|\.insert\(|\.rpc\(/);
  });
});
