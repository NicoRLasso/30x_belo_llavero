/**
 * Fix S-166 tras la prueba real en Telegram:
 *  - doble toque EN PARALELO a Pagar: `hayEnlaceRecien` no es atómica; tras
 *    insertar, `cedeAOtroEnlace` deja exactamente un enlace vigente y un mensaje;
 *  - "Pedir otro enlace": el mensaje viejo pasa a un texto corto sin teclado.
 * Base en memoria; Telegram simulado: nada sale a un chat real.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClienteAdmin } from '@/datos/admin';
import type { DepsBot } from '@/telegram/contexto';

vi.mock('server-only', () => ({}));

const { manejarCallbackPago } = await import('@/telegram/manejadores/callback-pago');
const { emitirEnlace } = await import('./emitir');
const { cedeAOtroEnlace } = await import('./tokens');
const { AHORA, CHAT, DUENO, INTENTO, LLAVE, montarEscenario, verificaciones } = await import('./testing/escenario');
const { MENSAJE_ENLACE_REEMPLAZADO } = await import('@/telegram/plantillas/verificacion');

const ENLACE = 500;
const A = 'aaaaaaaa-0000-4000-8000-000000000000';
const B = 'bbbbbbbb-0000-4000-8000-000000000000';

beforeEach(() => {
  vi.stubEnv('VERIFICACION_SIMULADA', '1');
  vi.stubEnv('APP_URL', 'https://belo-llavero.example');
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const en = (s: number) => new Date(AHORA.getTime() + s * 1000).toISOString();
const conEnlace = (esc: ReturnType<typeof montarEscenario>) => esc.enviados.filter((m) => m.botones?.[0]?.[0]?.url !== undefined);

function fila(id: string, creado: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    dueno_id: DUENO,
    llave_id: LLAVE,
    intento_id: INTENTO,
    chat_id: CHAT,
    token_hash: id.replaceAll('-', '').padEnd(64, '0'),
    sufijo: null,
    telegram_message_id: null,
    expira_en: en(600),
    usado_en: null,
    en_uso_hasta: null,
    resultado: null,
    creado_en: creado,
    ...extra,
  };
}

describe('cedeAOtroEnlace: orden total determinista', () => {
  it('dos enlaces sin usar: el anterior (creado_en) no cede; el posterior cede y queda reemplazado, en cualquier orden de llamada', async () => {
    for (const orden of [[A, B], [B, A]] as const) {
      const esc = montarEscenario();
      esc.db.sembrar('verificaciones_pago', fila(B, en(0)));
      esc.db.sembrar('verificaciones_pago', fila(A, en(1))); // A es posterior aunque su id sea menor
      const r: Record<string, boolean> = {};
      for (const id of orden) r[id] = await cedeAOtroEnlace(esc.db as never, id, INTENTO, AHORA);
      expect(r).toEqual({ [B]: false, [A]: true });
      expect(verificaciones(esc.db).find((f) => f.id === A)).toMatchObject({ resultado: 'reemplazado', usado_en: AHORA.toISOString() });
      expect(verificaciones(esc.db).find((f) => f.id === B)).toMatchObject({ usado_en: null });
    }
  });

  it('mismo creado_en: desempata el id', async () => {
    const esc = montarEscenario();
    esc.db.sembrar('verificaciones_pago', fila(B, en(0)));
    esc.db.sembrar('verificaciones_pago', fila(A, en(0)));
    expect(await cedeAOtroEnlace(esc.db as never, B, INTENTO, AHORA)).toBe(true);
    expect(await cedeAOtroEnlace(esc.db as never, A, INTENTO, AHORA)).toBe(false);
  });

  it('el propio ya no está sin usar (otro toque lo reemplazó) → cede', async () => {
    const esc = montarEscenario();
    esc.db.sembrar('verificaciones_pago', fila(A, en(0), { usado_en: en(0), resultado: 'reemplazado' }));
    esc.db.sembrar('verificaciones_pago', fila(B, en(0)));
    expect(await cedeAOtroEnlace(esc.db as never, A, INTENTO, AHORA)).toBe(true);
    expect(await cedeAOtroEnlace(esc.db as never, B, INTENTO, AHORA)).toBe(false);
  });

  it('un enlace anterior en canje (reserva vigente) no hace ceder; con la reserva vencida sí', async () => {
    const esc = montarEscenario();
    const viejo = esc.db.sembrar('verificaciones_pago', fila(A, en(-60), { en_uso_hasta: en(30) }));
    esc.db.sembrar('verificaciones_pago', fila(B, en(0)));
    expect(await cedeAOtroEnlace(esc.db as never, B, INTENTO, AHORA)).toBe(false);
    viejo.en_uso_hasta = en(-1);
    expect(await cedeAOtroEnlace(esc.db as never, B, INTENTO, AHORA)).toBe(true);
  });

  it('un fallo al releer no cede (se envía como antes) y no lanza', async () => {
    const db = {
      from: () => ({
        select: () => ({ eq: () => ({ is: async () => ({ data: null, error: { code: 'XX000' } }) }) }),
      }),
    } as unknown as ClienteAdmin;
    expect(await cedeAOtroEnlace(db, A, INTENTO, AHORA)).toBe(false);
  });
});

describe('doble toque en paralelo a Pagar', () => {
  it('dos callbacks a la vez: una sola fila vigente, UN solo mensaje con enlace, y ninguno se queda sin enviar', async () => {
    const esc = montarEscenario();
    await Promise.all([
      manejarCallbackPago(esc.ctxDe(`pagar:${INTENTO}`), esc.deps),
      manejarCallbackPago(esc.ctxDe(`pagar:${INTENTO}`), esc.deps),
    ]);
    const filas = verificaciones(esc.db);
    expect(filas).toHaveLength(2); // los dos pasaron `hayEnlaceRecien` (no es atómica)
    const vigentes = filas.filter((f) => f.usado_en === null);
    expect(vigentes).toHaveLength(1);
    expect(filas.filter((f) => f.resultado === 'reemplazado')).toHaveLength(1);
    expect(conEnlace(esc)).toHaveLength(1);
    expect(vigentes[0]?.telegram_message_id).toBe(ENLACE);
    expect(esc.enviados).toHaveLength(1); // ningún aviso de fallo
    expect(esc.db.filas('auditoria').filter((f) => f.evento === 'verificacion_emitida')).toHaveLength(1);
  });

  it('tres callbacks a la vez: igual, uno solo', async () => {
    const esc = montarEscenario();
    await Promise.all([1, 2, 3].map(() => manejarCallbackPago(esc.ctxDe(`pagar:${INTENTO}`), esc.deps)));
    expect(verificaciones(esc.db).filter((f) => f.usado_en === null)).toHaveLength(1);
    expect(conEnlace(esc)).toHaveLength(1);
  });

  it('dos "Pedir otro enlace" a la vez desde el mensaje del enlace: un enlace nuevo; el viejo cambia de texto y queda sin teclado', async () => {
    const esc = montarEscenario();
    await manejarCallbackPago(esc.ctxDe(`pagar:${INTENTO}`), esc.deps); // 500
    const despues: DepsBot = { ...esc.deps, ahora: () => new Date(en(20)) };
    const ctx = { ...esc.ctxDe(`pagar:${INTENTO}`), mensaje: { message_id: ENLACE } } as never;
    await Promise.all([manejarCallbackPago(ctx, despues), manejarCallbackPago(ctx, despues)]);
    expect(verificaciones(esc.db).filter((f) => f.usado_en === null)).toHaveLength(1);
    expect(conEnlace(esc)).toHaveLength(2); // 500 y uno nuevo
    expect(esc.telegram.quitarTeclado).toHaveBeenCalledWith(CHAT, ENLACE);
    expect(esc.telegram.editar).toHaveBeenCalledWith(CHAT, ENLACE, MENSAJE_ENLACE_REEMPLAZADO);
  });
});

describe('"Pedir otro enlace": el mensaje viejo cambia de texto', () => {
  it('el mensaje del enlace reemplazado pasa a "Este enlace ya no sirve…" sin teclado; la propuesta solo pierde el teclado', async () => {
    const esc = montarEscenario();
    await emitirEnlace(esc.ctxDe(), INTENTO, esc.deps, null); // 500, desde la propuesta (10)
    expect(esc.telegram.editar).not.toHaveBeenCalled();
    // Más tarde, desde la propuesta vieja: el enlace 500 se reemplaza.
    await emitirEnlace(esc.ctxDe(), INTENTO, { ...esc.deps, ahora: () => new Date(en(30)) }, null);
    expect(esc.telegram.editar.mock.calls).toEqual([[CHAT, ENLACE, MENSAJE_ENLACE_REEMPLAZADO]]);
    expect(esc.telegram.quitarTeclado).toHaveBeenCalledWith(CHAT, ENLACE);
  });

  it('si editar el texto falla o lanza, el mensaje igual queda sin teclado y el enlace nuevo se emite', async () => {
    for (const modo of ['false', 'lanza'] as const) {
      const esc = montarEscenario();
      await emitirEnlace(esc.ctxDe(), INTENTO, esc.deps, null);
      if (modo === 'false') esc.telegram.editar.mockResolvedValueOnce(false);
      else esc.telegram.editar.mockRejectedValueOnce(Object.assign(new Error('detalle'), { name: 'ErrorTelegram' }));
      const ctx = { ...esc.ctxDe(), mensaje: { message_id: ENLACE } } as never;
      await expect(emitirEnlace(ctx, INTENTO, { ...esc.deps, ahora: () => new Date(en(30)) }, null)).resolves.toBeUndefined();
      expect(esc.telegram.quitarTeclado).toHaveBeenCalledWith(CHAT, ENLACE);
      expect(conEnlace(esc)).toHaveLength(2);
      expect(verificaciones(esc.db).filter((f) => f.usado_en === null)).toHaveLength(1);
    }
  });
});
