/**
 * S-167: canje del enlace con base en memoria y `confirmarPago` SIMULADO (cambia
 * el intento como lo haría el real). El recorrido con el `confirmarPago` real
 * está en `canjear.recorrido.test.ts`; contra la base real, en `canjear.integracion.test.ts`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BaseMemoria } from '@/seguridad/dobles';

vi.mock('server-only', () => ({}));

const m = vi.hoisted(() => ({ confirmarPago: vi.fn(), registrar: vi.fn() }));
vi.mock('@/pagos/confirmar', () => ({
  confirmarPago: m.confirmarPago,
  sufijoDeSwap: (s: string) => s.slice(0, 8).toLowerCase(),
}));
vi.mock('@/datos/auditoria', async (original) => {
  const real = await original<typeof import('@/datos/auditoria')>();
  m.registrar.mockImplementation(real.registrar);
  return { ...real, registrar: m.registrar };
});

const { confirmarEnlace, consultarEnlace, RESERVA_S } = await import('./canjear');
const { crearEnlace, hashDeToken } = await import('./tokens');
const { AHORA, CHAT, DUENO, DUENO_B, INTENTO, INTENTO_B, LLAVE, LLAVE_B, llaveDe, montarEscenario } = await import(
  './testing/escenario'
);

const SWAP_NUEVO = 'abcdef01-0000-4000-8000-000000000000';
const MS = (s: number) => new Date(AHORA.getTime() + s * 1000).toISOString();

let errores: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.stubEnv('VERIFICACION_SIMULADA', '1');
  m.confirmarPago.mockReset();
  m.registrar.mockClear();
  errores = vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllEnvs();
  errores.mockRestore();
});

/** Escenario de S-166 más la llave, el espacio vigente y un enlace vigente del intento. */
async function preparar(opc: { intento?: string; llaveId?: string; duenoId?: string; espacioVence?: number; sufijo?: string | null } = {}) {
  const esc = montarEscenario();
  esc.db.sembrar('llaves', { ...llaveDe() });
  esc.db.sembrar('llaves', { ...llaveDe({ id: LLAVE_B, dueno_id: DUENO_B, telegram_chat_id: CHAT + 1 }) });
  esc.db.sembrar('espacios', { dueno_id: DUENO, expira_en: MS(opc.espacioVence ?? 3600) });
  esc.db.sembrar('espacios', { dueno_id: DUENO_B, expira_en: MS(3600) });
  const { id, token } = await crearEnlace(esc.db as never, {
    duenoId: opc.duenoId ?? DUENO,
    llaveId: opc.llaveId ?? LLAVE,
    intentoId: opc.intento ?? INTENTO,
    chatId: CHAT,
    sufijo: opc.sufijo === undefined ? '77777777' : opc.sufijo,
    ahora: AHORA,
  });
  await esc.db.from('verificaciones_pago').update({ telegram_message_id: 500 }).eq('id', id);
  const fila = () => esc.db.filas('verificaciones_pago').find((f) => f.id === id) ?? {};
  const intento = () => esc.db.filas('intentos_pago').find((f) => f.id === INTENTO) ?? {};
  return { ...esc, id, token, fila, intento };
}

/** `confirmarPago` simulado: aplica `cambio` al intento, como haría el real. */
function confirmarQue(db: BaseMemoria, cambio: Record<string, unknown> | null) {
  m.confirmarPago.mockImplementation(async (_origen: unknown, intentoId: string) => {
    if (cambio === null) return;
    for (const f of db.filas('intentos_pago')) if (f.id === intentoId) Object.assign(f, cambio);
  });
}

describe('confirmarEnlace: cada fila de la tabla "antes → después"', () => {
  it('ya estaba pagado → ya_pagado, sin llamar a confirmarPago; fila usada con resultado pagado', async () => {
    const e = await preparar();
    Object.assign(e.intento(), { estado: 'pagado' });
    expect(await confirmarEnlace(e.token, e.deps)).toEqual({ estado: 'ya_pagado' });
    expect(m.confirmarPago).not.toHaveBeenCalled();
    expect(e.fila()).toMatchObject({ usado_en: AHORA.toISOString(), resultado: 'pagado', en_uso_hasta: null });
  });

  it('pasó a pagado → pagado con comercio y monto del intento; fila usada', async () => {
    const e = await preparar();
    confirmarQue(e.db, { estado: 'pagado' });
    expect(await confirmarEnlace(e.token, e.deps)).toEqual({ estado: 'pagado', comercio: 'Tienda Don Jose', montoCop: 35_000 });
    expect(m.confirmarPago).toHaveBeenCalledTimes(1);
    expect(e.fila()).toMatchObject({ resultado: 'pagado', en_uso_hasta: null });
    expect(e.fila().usado_en).not.toBeNull();
  });

  it('confirmarPago recibe el chat, la llave fresca, el mensaje del enlace y el sufijo de la fila', async () => {
    const e = await preparar();
    confirmarQue(e.db, { estado: 'pagado' });
    await confirmarEnlace(e.token, e.deps);
    const [origen, intentoId, deps, sufijo] = m.confirmarPago.mock.calls[0] ?? [];
    expect(origen).toEqual({ chatId: CHAT, llave: llaveDe(), mensaje: { message_id: 500 } });
    expect(intentoId).toBe(INTENTO);
    expect(deps).toBe(e.deps);
    expect(sufijo).toBe('77777777');
  });

  it('cambió swap_id (sigue pagable) → recotizado; guarda el sufijo nuevo y libera la reserva', async () => {
    const e = await preparar();
    confirmarQue(e.db, { swap_id: SWAP_NUEVO, decision: { recotizado: true } });
    expect(await confirmarEnlace(e.token, e.deps)).toEqual({ estado: 'recotizado', comercio: 'Tienda Don Jose', montoCop: 35_000 });
    expect(e.fila()).toMatchObject({ sufijo: 'abcdef01', en_uso_hasta: null, usado_en: null });
    // El segundo toque en la página paga con el sufijo nuevo.
    confirmarQue(e.db, { estado: 'pagado' });
    expect((await confirmarEnlace(e.token, e.deps)).estado).toBe('pagado');
    expect(m.confirmarPago).toHaveBeenCalledTimes(2);
    expect(m.confirmarPago.mock.calls[1]?.[3]).toBe('abcdef01');
  });

  it('ya estaba cancelado → cancelado, sin llamar a confirmarPago; fila usada', async () => {
    const e = await preparar();
    Object.assign(e.intento(), { estado: 'cancelado' });
    expect(await confirmarEnlace(e.token, e.deps)).toEqual({ estado: 'cancelado' });
    expect(m.confirmarPago).not.toHaveBeenCalled();
    expect(e.fila()).toMatchObject({ resultado: 'cancelado', en_uso_hasta: null });
  });

  it('pasó a cancelado → no_permitido; fila usada', async () => {
    const e = await preparar();
    confirmarQue(e.db, { estado: 'cancelado' });
    expect(await confirmarEnlace(e.token, e.deps)).toEqual({ estado: 'no_permitido' });
    expect(e.fila()).toMatchObject({ resultado: 'no_permitido', en_uso_hasta: null });
  });

  it('sigue igual → error, la reserva queda liberada y el mismo enlace se puede reintentar', async () => {
    const e = await preparar();
    confirmarQue(e.db, null);
    expect(await confirmarEnlace(e.token, e.deps)).toEqual({ estado: 'error' });
    expect(e.fila()).toMatchObject({ en_uso_hasta: null, usado_en: null, resultado: null });
    expect(await confirmarEnlace(e.token, e.deps)).toEqual({ estado: 'error' });
    expect(m.confirmarPago).toHaveBeenCalledTimes(2);
  });

  it('un intento no pagable (en_excepcion) → invalido sin llamar y con la reserva liberada', async () => {
    const e = await preparar();
    Object.assign(e.intento(), { estado: 'en_excepcion' });
    expect(await confirmarEnlace(e.token, e.deps)).toEqual({ estado: 'invalido' });
    expect(m.confirmarPago).not.toHaveBeenCalled();
    expect(e.fila()).toMatchObject({ en_uso_hasta: null, usado_en: null });
  });

  it('abrir otra vez tras pagado → ya_pagado (fila usada) sin llamar otra vez', async () => {
    const e = await preparar();
    confirmarQue(e.db, { estado: 'pagado' });
    await confirmarEnlace(e.token, e.deps);
    expect(await confirmarEnlace(e.token, e.deps)).toEqual({ estado: 'ya_pagado' });
    expect(await consultarEnlace(e.token, e.deps)).toEqual({ estado: 'ya_pagado' });
    expect(m.confirmarPago).toHaveBeenCalledTimes(1);
  });

  it('audita verificacion_confirmada solo con intentoId y resultado', async () => {
    const e = await preparar();
    confirmarQue(e.db, { estado: 'pagado' });
    await confirmarEnlace(e.token, e.deps);
    const aud = e.db.filas('auditoria').filter((f) => f.evento === 'verificacion_confirmada');
    expect(aud).toHaveLength(1);
    expect(aud[0]?.datos).toEqual({ intentoId: INTENTO, resultado: 'pagado' });
  });
});

describe('pertenencia: espacio, llave, dueño y chat', () => {
  it('espacio vencido → invalido y 0 pagos', async () => {
    const e = await preparar({ espacioVence: -1 });
    expect(await confirmarEnlace(e.token, e.deps)).toEqual({ estado: 'invalido' });
    expect(await consultarEnlace(e.token, e.deps)).toEqual({ estado: 'invalido' });
    expect(m.confirmarPago).not.toHaveBeenCalled();
    expect(e.fila()).toMatchObject({ en_uso_hasta: null });
  });

  it('intento.llave_id distinto de fila.llave_id (intento de otra llave) → invalido y 0 pagos', async () => {
    const e = await preparar({ intento: INTENTO_B });
    expect(await confirmarEnlace(e.token, e.deps)).toEqual({ estado: 'invalido' });
    expect(await consultarEnlace(e.token, e.deps)).toEqual({ estado: 'invalido' });
    expect(m.confirmarPago).not.toHaveBeenCalled();
  });

  it('intento.dueno_id distinto de fila.dueno_id → invalido y 0 pagos', async () => {
    const e = await preparar();
    Object.assign(e.intento(), { dueno_id: DUENO_B });
    expect(await confirmarEnlace(e.token, e.deps)).toEqual({ estado: 'invalido' });
    expect(await consultarEnlace(e.token, e.deps)).toEqual({ estado: 'invalido' });
    expect(m.confirmarPago).not.toHaveBeenCalled();
  });

  it('fila con dueño de otro espacio (llave de A, dueño B) → invalido', async () => {
    const e = await preparar({ duenoId: DUENO_B });
    expect(await confirmarEnlace(e.token, e.deps)).toEqual({ estado: 'invalido' });
    expect(m.confirmarPago).not.toHaveBeenCalled();
  });

  it('llave revinculada a otro chat después de emitir → invalido y 0 pagos', async () => {
    const e = await preparar();
    for (const f of e.db.filas('llaves')) if (f.id === LLAVE) f.telegram_chat_id = CHAT + 99;
    expect(await consultarEnlace(e.token, e.deps)).toEqual({ estado: 'invalido' });
    expect(await confirmarEnlace(e.token, e.deps)).toEqual({ estado: 'invalido' });
    expect(m.confirmarPago).not.toHaveBeenCalled();
  });
});

describe('tokens que no sirven: misma respuesta, sin datos, 0 pagos', () => {
  it('mal formado, inexistente, reemplazado y no string → invalido; vencido → vencido', async () => {
    const e = await preparar();
    const reemplazado = e.token;
    const nuevo = await crearEnlace(e.db as never, { duenoId: DUENO, llaveId: LLAVE, intentoId: INTENTO, chatId: CHAT, sufijo: null, ahora: AHORA });
    for (const t of ['x', `${nuevo.token}=`, 'A'.repeat(43), reemplazado, 42, null, undefined, { token: nuevo.token }]) {
      expect(await confirmarEnlace(t, e.deps)).toEqual({ estado: 'invalido' });
      expect(await consultarEnlace(t, e.deps)).toEqual({ estado: 'invalido' });
    }
    const tarde = { ...e.deps, ahora: () => new Date(AHORA.getTime() + 601_000) };
    expect(await confirmarEnlace(nuevo.token, tarde)).toEqual({ estado: 'vencido' });
    expect(await consultarEnlace(nuevo.token, tarde)).toEqual({ estado: 'vencido' });
    expect(m.confirmarPago).not.toHaveBeenCalled();
  });
});

describe('interruptor apagado', () => {
  it.each(['', '0', 'true'])('VERIFICACION_SIMULADA=%j → desactivado, sin leer la base y 0 pagos', async (valor) => {
    const e = await preparar();
    vi.stubEnv('VERIFICACION_SIMULADA', valor);
    const from = vi.spyOn(e.db, 'from');
    expect(await consultarEnlace(e.token, e.deps)).toEqual({ estado: 'desactivado' });
    expect(await confirmarEnlace(e.token, e.deps)).toEqual({ estado: 'desactivado' });
    expect(from).not.toHaveBeenCalled();
    expect(m.confirmarPago).not.toHaveBeenCalled();
  });
});

describe('reserva', () => {
  it('dura 60 s (la ruta de confirmar tiene maxDuration = 60): mientras corre confirmarPago, en_uso_hasta = ahora + 60 s', async () => {
    expect(RESERVA_S).toBe(60);
    const e = await preparar();
    let durante: unknown;
    m.confirmarPago.mockImplementation(async (_o: unknown, intentoId: string) => {
      durante = e.fila().en_uso_hasta;
      for (const f of e.db.filas('intentos_pago')) if (f.id === intentoId) Object.assign(f, { estado: 'pagado' });
    });
    expect((await confirmarEnlace(e.token, e.deps)).estado).toBe('pagado');
    expect(durante).toBe(MS(60));
  });

  it('una reserva tomada hace 59 s todavía bloquea', async () => {
    const e = await preparar();
    Object.assign(e.fila(), { en_uso_hasta: MS(RESERVA_S - 59) });
    expect(await confirmarEnlace(e.token, e.deps)).toEqual({ estado: 'error' });
    expect(m.confirmarPago).not.toHaveBeenCalled();
  });

  it('con la reserva tomada → error sin llamar a confirmarPago', async () => {
    const e = await preparar();
    Object.assign(e.fila(), { en_uso_hasta: MS(RESERVA_S) });
    expect(await confirmarEnlace(e.token, e.deps)).toEqual({ estado: 'error' });
    expect(m.confirmarPago).not.toHaveBeenCalled();
  });

  it('una reserva ya vencida se puede tomar', async () => {
    const e = await preparar();
    Object.assign(e.fila(), { en_uso_hasta: MS(-1) });
    confirmarQue(e.db, { estado: 'pagado' });
    expect((await confirmarEnlace(e.token, e.deps)).estado).toBe('pagado');
  });

  it('dos confirmarEnlace a la vez: el segundo responde error y confirmarPago corre una vez', async () => {
    const e = await preparar();
    let soltar: () => void = () => undefined;
    m.confirmarPago.mockImplementation(
      () =>
        new Promise<void>((r) => {
          soltar = () => {
            Object.assign(e.intento(), { estado: 'pagado' });
            r();
          };
        }),
    );
    const primero = confirmarEnlace(e.token, e.deps);
    await vi.waitFor(() => expect(m.confirmarPago).toHaveBeenCalledTimes(1));
    expect(await confirmarEnlace(e.token, e.deps)).toEqual({ estado: 'error' });
    soltar();
    expect((await primero).estado).toBe('pagado');
    expect(m.confirmarPago).toHaveBeenCalledTimes(1);
  });

  it('otro enlace del mismo intento en canje → error sin pagar (dos enlaces vigentes por una carrera de toques)', async () => {
    const e = await preparar();
    const otro = await crearEnlace(e.db as never, { duenoId: DUENO, llaveId: LLAVE, intentoId: INTENTO, chatId: CHAT, sufijo: null, ahora: AHORA });
    // El primero queda en canje (como si se hubiera reservado antes del segundo toque a Pagar).
    Object.assign(e.fila(), { usado_en: null, resultado: null, en_uso_hasta: MS(RESERVA_S) });
    expect(await confirmarEnlace(otro.token, e.deps)).toEqual({ estado: 'error' });
    expect(m.confirmarPago).not.toHaveBeenCalled();
    const filaOtro = e.db.filas('verificaciones_pago').find((f) => f.id === otro.id);
    expect(filaOtro).toMatchObject({ en_uso_hasta: null, usado_en: null });
  });
});

describe('consultarEnlace', () => {
  it('listo con comercio, ciudad, monto, dueño y vencimiento', async () => {
    const e = await preparar();
    expect(await consultarEnlace(e.token, e.deps)).toEqual({
      estado: 'listo',
      comercio: 'Tienda Don Jose',
      ciudad: 'Pereira',
      montoCop: 35_000,
      dueno: 'Camilo',
      venceEn: MS(600),
    });
  });

  it('cancelado y aprobado_excepcion', async () => {
    const e = await preparar();
    Object.assign(e.intento(), { estado: 'aprobado_excepcion' });
    expect((await consultarEnlace(e.token, e.deps)).estado).toBe('listo');
    Object.assign(e.intento(), { estado: 'cancelado' });
    expect(await consultarEnlace(e.token, e.deps)).toEqual({ estado: 'cancelado' });
  });

  it('no hace ninguna escritura (update/insert/upsert/delete/rpc en 0)', async () => {
    const e = await preparar();
    const antes = { escrituras: e.db.escrituras.length, rpcs: e.db.rpcs.length };
    const rpc = vi.spyOn(e.db, 'rpc');
    for (const t of [e.token, 'x', 'A'.repeat(43)]) await consultarEnlace(t, e.deps);
    Object.assign(e.intento(), { estado: 'pagado' });
    await consultarEnlace(e.token, e.deps);
    expect(e.db.escrituras.length).toBe(antes.escrituras);
    expect(e.db.rpcs.length).toBe(antes.rpcs);
    expect(rpc).not.toHaveBeenCalled();
    expect(m.confirmarPago).not.toHaveBeenCalled();
  });
});

describe('nada registra el token ni su hash', () => {
  it('console.error, auditoría y registrar no los contienen, tampoco cuando la base falla', async () => {
    const e = await preparar();
    confirmarQue(e.db, { estado: 'pagado' });
    await consultarEnlace(e.token, e.deps);
    await confirmarEnlace(e.token, e.deps);
    const roto = { ...e.deps, db: { from: () => { throw new Error(`boom ${e.token}`); } } as never };
    expect(await confirmarEnlace(e.token, roto)).toEqual({ estado: 'error' });
    expect(await consultarEnlace(e.token, roto)).toEqual({ estado: 'invalido' });
    const registrado = JSON.stringify([errores.mock.calls, m.registrar.mock.calls, e.db.filas('auditoria')]);
    expect(registrado).not.toContain(e.token);
    expect(registrado).not.toContain(hashDeToken(e.token));
  });
});
