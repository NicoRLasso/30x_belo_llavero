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

const { despachar, elegirIntento, TEXTO_FUERA_DE_ALCANCE, TEXTO_ELEGIR_PAGO, TEXTO_PERMISO_SIN_QR, TEXTO_QUIERE_PAGAR, VENTANA_INTENTO_MS } =
  await import('./despachador');

const AHORA = new Date('2026-11-28T15:00:00Z');
const INTENTO_ID = '44444444-4444-4444-8444-444444444444';
const ID_JOSE = '55555555-5555-4555-8555-555555555555';
const ID_DROGUERIA = '66666666-6666-4666-8666-666666666666';
const ID_CATORCE = '77777777-7777-4777-8777-777777777777';
const JOSE: FilaI = { id: ID_JOSE, comercio_nombre: 'TIENDA DON JOSE', monto_cop: 35000 };
const DROGUERIA: FilaI = { id: ID_DROGUERIA, comercio_nombre: 'DROGUERIA SAN RAFAEL', monto_cop: 180000 };
const CATORCE: FilaI = { id: ID_CATORCE, comercio_nombre: 'TIENDA LA 14', monto_cop: 20000 };
const UNO: FilaI = { id: INTENTO_ID, comercio_nombre: 'TIENDA DON JOSE', monto_cop: 35000 };
const conTexto = (texto: string) => ({ ...ctx, texto }) as ContextoBot;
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
  limite?: number;
}

/** Base falsa de solo lectura: devuelve `intentos` si hay, y falla ante cualquier escritura. */
interface FilaI {
  id: string;
  comercio_nombre: string;
  monto_cop: number;
}
function armar(intentos: FilaI[]) {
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
        limit: (n: number) => ((c.limite = n), b),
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

  it('fuera_de_alcance -> texto neutral con el menú, sin reglas ni dueño', async () => {
    const { deps } = armar([]);
    await despachar(ctx, 'fuera_de_alcance', deps);
    expect(m.enviarMenu).toHaveBeenCalledWith(ctx, deps, TEXTO_FUERA_DE_ALCANCE);
    expect(TEXTO_FUERA_DE_ALCANCE).toBe(
      'Con eso no te puedo ayudar. Yo te ayudo a pagar con la foto del QR y a ver cuánto te queda.',
    );
    expect(TEXTO_FUERA_DE_ALCANCE.toLowerCase()).not.toContain('regla');
    expect(m.nombreDeDueno).not.toHaveBeenCalled();
  });

  it('pedir_excepcion con un solo intento y texto sin nombre -> ese intento', async () => {
    const { deps, consultas, enviar } = armar([UNO]);
    await despachar(conTexto('pídele permiso a Camilo'), 'pedir_excepcion', deps);
    expect(m.iniciarPermiso).toHaveBeenCalledWith(expect.anything(), INTENTO_ID, deps);
    expect(enviar).not.toHaveBeenCalled();
    // Solo intentos de la llave del chat, bloqueados, de los últimos 15 minutos.
    expect(consultas[0]).toMatchObject({
      tabla: 'intentos_pago',
      filtros: { llave_id: LLAVE.id, estado: 'bloqueado' },
      desde: new Date(AHORA.getTime() - VENTANA_INTENTO_MS).toISOString(),
      limite: 5,
    });
    expect(VENTANA_INTENTO_MS).toBe(15 * 60_000);
  });

  it('pedir_excepcion sin intento bloqueado reciente -> pide la foto del QR', async () => {
    const { deps, enviar } = armar([]);
    await despachar(ctx, 'pedir_excepcion', deps);
    expect(m.iniciarPermiso).not.toHaveBeenCalled();
    expect(enviar).toHaveBeenCalledWith(ctx.chatId, TEXTO_PERMISO_SIN_QR);
  });

  it('Don José y la droguería, texto "pide permiso para la droguería" -> el de la droguería', async () => {
    const { deps, enviar } = armar([JOSE, DROGUERIA]);
    await despachar(conTexto('pide permiso para la droguería'), 'pedir_excepcion', deps);
    expect(m.iniciarPermiso).toHaveBeenCalledWith(expect.anything(), ID_DROGUERIA, deps);
    expect(enviar).not.toHaveBeenCalled();
  });

  it('el fallo real: "me podrías dejar pasar el pago grande de la droguería" -> la droguería, no el último', async () => {
    const { deps } = armar([JOSE, DROGUERIA]);
    await despachar(conTexto('me podrías dejar pasar el pago grande de la droguería'), 'pedir_excepcion', deps);
    expect(m.iniciarPermiso).toHaveBeenCalledWith(expect.anything(), ID_DROGUERIA, deps);
  });

  it('el mismo par, texto "pide permiso" -> pregunta con dos botones permiso:<id>', async () => {
    const { deps, enviar } = armar([JOSE, DROGUERIA]);
    await despachar(conTexto('pide permiso'), 'pedir_excepcion', deps);
    expect(m.iniciarPermiso).not.toHaveBeenCalled();
    expect(enviar).toHaveBeenCalledWith(ctx.chatId, TEXTO_ELEGIR_PAGO, [
      [{ texto: 'Tienda Don Jose · $35.000', datos: `permiso:${ID_JOSE}` }],
      [{ texto: 'Drogueria San Rafael · $180.000', datos: `permiso:${ID_DROGUERIA}` }],
    ]);
    expect(TEXTO_ELEGIR_PAGO).toBe('¿Para cuál pago quieres pedir permiso?');
  });

  it('"TIENDA DON JOSE" y "TIENDA LA 14" con texto "la tienda" -> pregunta (ambiguo)', async () => {
    const { deps, enviar } = armar([JOSE, CATORCE]);
    await despachar(conTexto('pídele permiso para la tienda'), 'pedir_excepcion', deps);
    expect(m.iniciarPermiso).not.toHaveBeenCalled();
    expect(enviar).toHaveBeenCalledTimes(1);
    const botones = (enviar.mock.calls[0] as unknown as [number, string, { datos: string }[][]])[2];
    expect(botones.map((f) => f[0]?.datos)).toEqual([`permiso:${ID_JOSE}`, `permiso:${ID_CATORCE}`]);
  });

  it('el texto nunca llega a un mensaje enviado ni a un botón', async () => {
    const { deps, enviar } = armar([JOSE, DROGUERIA]);
    const frase = 'xyzzy-secreto-123 pide permiso';
    await despachar(conTexto(frase), 'pedir_excepcion', deps);
    expect(JSON.stringify(enviar.mock.calls)).not.toContain('xyzzy');
    await despachar(conTexto(frase), 'fuera_de_alcance', deps);
    expect(JSON.stringify(m.enviarMenu.mock.calls.map((c) => (c as unknown[])[2]))).not.toContain('xyzzy');
  });

  it('un texto que nombra un comercio inexistente no crea nada: solo se elige entre los del servidor', async () => {
    const { deps, escrituras } = armar([JOSE, DROGUERIA]);
    await despachar(conTexto('pide permiso para la ferretería, son $900.000'), 'pedir_excepcion', deps);
    expect(m.iniciarPermiso).not.toHaveBeenCalled();
    expect(escrituras).toEqual([]);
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
    const { deps, escrituras } = armar([UNO]);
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

describe('un solo intento bloqueado', () => {
  it('texto que nombra otra cosa -> pregunta con botón del intento y Cancelar', async () => {
    const { deps, enviar } = armar([UNO]);
    await despachar(conTexto('déjame pasar el pago de la droguería'), 'pedir_excepcion', deps);
    expect(m.iniciarPermiso).not.toHaveBeenCalled();
    expect(enviar).toHaveBeenCalledWith(ctx.chatId, 'Solo tengo pendiente este pago. ¿Quieres pedir permiso para este?', [
      [{ texto: 'Tienda Don Jose · $35.000', datos: `permiso:${INTENTO_ID}` }],
      [{ texto: 'Cancelar', datos: `cancelar:${INTENTO_ID}` }],
    ]);
  });
  it.each(['pide permiso', 'pídele permiso a Camilo', 'pide permiso para la tienda de don José'])(
    '%j -> directo',
    async (t) => {
      const { deps } = armar([UNO]);
      await despachar(conTexto(t), 'pedir_excepcion', deps);
      expect(m.iniciarPermiso).toHaveBeenCalledWith(expect.anything(), INTENTO_ID, deps);
    },
  );
});

describe('elegirIntento (regla de coincidencia)', () => {
  const sinTildes = (t: string) => elegirIntento([JOSE, DROGUERIA], t);
  it('ignora tildes, mayúsculas y palabras de menos de 4 letras', () => {
    expect(sinTildes('DROGUERÍA')).toEqual({ tipo: 'uno', intento: DROGUERIA });
    expect(sinTildes('el san de don')).toMatchObject({ tipo: 'preguntar' });
  });
  it('sin intentos -> ninguno', () => {
    expect(elegirIntento([], 'la droguería')).toEqual({ tipo: 'ninguno' });
  });
  it('si coinciden varios, pregunta solo entre los que coinciden', () => {
    expect(elegirIntento([JOSE, DROGUERIA, CATORCE], 'la tienda')).toEqual({ tipo: 'preguntar', intentos: [JOSE, CATORCE] });
  });
});
