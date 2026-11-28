/**
 * Pulido del chat de la verificación simulada (S-166, tras la prueba real en
 * Telegram). Con el interruptor encendido:
 *  A) al emitir, la propuesta pierde su teclado y el mensaje del enlace lleva
 *     "Confirmar que soy yo" y Cancelar;
 *  B) dos toques seguidos a Pagar emiten un solo enlace;
 *  C) Cancelar con un enlace vigente lo cierra (`cancelado`) y le quita el botón.
 * Base en memoria; Telegram simulado: nada sale a un chat real.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Boton } from '@/telegram/cliente';
import type { ContextoBot, DepsBot } from '@/telegram/contexto';

vi.mock('server-only', () => ({}));

const { manejarCallbackPago } = await import('@/telegram/manejadores/callback-pago');
const { emitirEnlace } = await import('./emitir');
const { cerrarEnlacesDeCancelado } = await import('./cerrar');
const { crearEnlace, hayEnlaceRecien, VENTANA_DOBLE_TOQUE_S } = await import('./tokens');
const { AHORA, CHAT, INTENTO, montarEscenario, verificaciones } = await import('./testing/escenario');
const { MENSAJE_PAGO_CANCELADO, MENSAJE_YA_PAGADO } = await import('@/telegram/plantillas/pago');

const PROPUESTA = 10; // message_id del mensaje de la propuesta en el escenario
const ENLACE = 500; // primer message_id que devuelve el Telegram simulado

let errores: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.stubEnv('VERIFICACION_SIMULADA', '1');
  vi.stubEnv('APP_URL', 'https://belo-llavero.example');
  errores = vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllEnvs();
  errores.mockRestore();
});

const en = (s: number) => new Date(AHORA.getTime() + s * 1000);
const registros = () => errores.mock.calls.flat().map(String).join('\n');

/** ctx del escenario tocando el botón `data` en el mensaje `messageId`. */
function ctxEn(esc: ReturnType<typeof montarEscenario>, data: string, messageId: number): ContextoBot {
  const c = esc.ctxDe(data);
  return { ...c, mensaje: { message_id: messageId } } as unknown as ContextoBot;
}

function urlDe(botones: Boton[][] | undefined): string {
  const b = botones?.[0]?.[0];
  if (b?.url === undefined) throw new Error('sin botón URL');
  return b.url;
}

describe('A) al emitir: la propuesta pierde el teclado y el enlace lleva Confirmar y Cancelar', () => {
  it('mensaje del enlace con dos botones; quitarTeclado sobre la propuesta; sin editar texto', async () => {
    const esc = montarEscenario();
    await manejarCallbackPago(esc.ctxDe(`pagar:${INTENTO}`), esc.deps);
    expect(esc.enviados).toHaveLength(1);
    const botones = esc.enviados[0]?.botones;
    expect(botones).toHaveLength(2);
    expect(botones?.[0]).toHaveLength(1);
    expect(botones?.[0]?.[0]?.texto).toBe('Confirmar que soy yo');
    expect(urlDe(botones)).toMatch(/^https:\/\/belo-llavero\.example\/verificar#[A-Za-z0-9_-]{43}$/);
    expect(botones?.[1]?.[1]).toEqual({ texto: 'Cancelar', datos: `cancelar:${INTENTO}` });
    expect(esc.telegram.quitarTeclado).toHaveBeenCalledOnce();
    expect(esc.telegram.quitarTeclado).toHaveBeenCalledWith(CHAT, PROPUESTA);
    expect(esc.telegram.editar).not.toHaveBeenCalled();
  });

  it('si Telegram no acepta el mensaje del enlace, la propuesta conserva su teclado', async () => {
    const esc = montarEscenario({ enviarFalla: true });
    await emitirEnlace(esc.ctxDe(), INTENTO, esc.deps, null);
    expect(esc.telegram.quitarTeclado).not.toHaveBeenCalled();
  });

  it('quitarTeclado devuelve false, lanza o no existe: el enlace queda emitido y auditado, sin token en los registros', async () => {
    for (const modo of ['false', 'lanza', 'sin_metodo'] as const) {
      errores.mockClear();
      const esc = montarEscenario();
      if (modo === 'false') esc.telegram.quitarTeclado.mockResolvedValueOnce(false);
      if (modo === 'lanza') {
        esc.telegram.quitarTeclado.mockImplementationOnce(async () => {
          const e = new Error('Bad Request: detalle de Telegram');
          e.name = 'ErrorTelegram';
          throw e;
        });
      }
      const deps: DepsBot =
        modo === 'sin_metodo' ? { ...esc.deps, telegram: { ...esc.telegram, quitarTeclado: undefined } } : esc.deps;
      await expect(emitirEnlace(esc.ctxDe(), INTENTO, deps, null)).resolves.toBeUndefined();
      const fila = verificaciones(esc.db)[0];
      expect(fila?.telegram_message_id).toBe(ENLACE);
      expect(esc.db.filas('auditoria').filter((f) => f.evento === 'verificacion_emitida')).toHaveLength(1);
      expect(esc.enviados).toHaveLength(1); // ningún aviso de fallo a la persona
      expect(registros()).toContain('no se quitó el teclado de la propuesta');
      if (modo === 'lanza') {
        expect(registros()).toContain('(ErrorTelegram)');
        expect(registros()).not.toContain('detalle de Telegram');
      }
      const url = urlDe(esc.enviados[0]?.botones);
      for (const secreto of [url, url.slice(url.indexOf('#') + 1), String(fila?.token_hash)]) {
        expect(registros()).not.toContain(secreto);
      }
    }
  });

  it('con el interruptor apagado, Pagar no pasa por aquí (confirmarPago de siempre): ni quitarTeclado ni enlace', async () => {
    vi.stubEnv('VERIFICACION_SIMULADA', '');
    const esc = montarEscenario({ estado: 'pagado' });
    await manejarCallbackPago(esc.ctxDe(`pagar:${INTENTO}`), esc.deps);
    expect(esc.telegram.quitarTeclado).not.toHaveBeenCalled();
    expect(verificaciones(esc.db)).toEqual([]);
    expect(esc.enviados.map((e) => e.texto)).toEqual([MENSAJE_YA_PAGADO]);
  });
});

describe('B) doble toque a Pagar', () => {
  it('dos toques en el mismo instante: una sola fila, un solo mensaje, la propuesta se edita una vez', async () => {
    const esc = montarEscenario();
    await manejarCallbackPago(esc.ctxDe(`pagar:${INTENTO}`), esc.deps);
    await manejarCallbackPago(esc.ctxDe(`pagar:${INTENTO}`), esc.deps);
    expect(verificaciones(esc.db)).toHaveLength(1);
    expect(verificaciones(esc.db)[0]?.usado_en).toBeNull();
    expect(esc.enviados).toHaveLength(1);
    expect(esc.telegram.quitarTeclado).toHaveBeenCalledOnce();
    expect(esc.telegram.responderCallback).toHaveBeenCalledTimes(2);
  });

  it('justo antes de 5 s no emite; a los 5 s o más emite y reemplaza el anterior', async () => {
    const esc = montarEscenario();
    await emitirEnlace(esc.ctxDe(), INTENTO, esc.deps, null);
    await emitirEnlace(esc.ctxDe(), INTENTO, { ...esc.deps, ahora: () => en(VENTANA_DOBLE_TOQUE_S - 1) }, null);
    expect(verificaciones(esc.db)).toHaveLength(1);
    await emitirEnlace(esc.ctxDe(), INTENTO, { ...esc.deps, ahora: () => en(VENTANA_DOBLE_TOQUE_S) }, null);
    const [a, b] = verificaciones(esc.db);
    expect(a).toMatchObject({ resultado: 'reemplazado' });
    expect(b).toMatchObject({ usado_en: null });
    expect(esc.enviados).toHaveLength(2);
  });

  it('un enlace en canje, usado o de otro intento no cuenta como doble toque', async () => {
    const esc = montarEscenario();
    const base = { duenoId: esc.llave.dueno_id, llaveId: esc.llave.id, chatId: CHAT, sufijo: null, ahora: AHORA };
    await crearEnlace(esc.db as never, { ...base, intentoId: INTENTO });
    const fila = verificaciones(esc.db)[0];
    if (!fila) throw new Error('sin fila');
    fila.telegram_message_id = ENLACE; // entregado (sin mensaje no cuenta: ver D)
    expect(await hayEnlaceRecien(esc.db as never, INTENTO, AHORA, PROPUESTA)).toBe(true);
    fila.en_uso_hasta = en(30).toISOString();
    expect(await hayEnlaceRecien(esc.db as never, INTENTO, AHORA, PROPUESTA)).toBe(false);
    fila.en_uso_hasta = null;
    fila.usado_en = AHORA.toISOString();
    expect(await hayEnlaceRecien(esc.db as never, INTENTO, AHORA, PROPUESTA)).toBe(false);
    expect(await hayEnlaceRecien(esc.db as never, '99999999-9999-4999-8999-999999999999', AHORA, PROPUESTA)).toBe(false);
    expect(await hayEnlaceRecien(esc.db as never, 'no-es-uuid', AHORA, PROPUESTA)).toBe(false);
  });

  it('(iii) tocar Pagar en el propio mensaje del enlace (recotizado) emite aunque sea dentro de 5 s', async () => {
    const esc = montarEscenario();
    await emitirEnlace(esc.ctxDe(), INTENTO, esc.deps, null);
    expect(verificaciones(esc.db)[0]?.telegram_message_id).toBe(ENLACE);
    // El canje recotizó: el mensaje del enlace ahora tiene Pagar con el sufijo nuevo.
    await emitirEnlace(ctxEn(esc, `pagar:${INTENTO}:abcdef01`, ENLACE), INTENTO, esc.deps, 'abcdef01');
    const [a, b] = verificaciones(esc.db);
    expect(a).toMatchObject({ resultado: 'reemplazado' });
    expect(b).toMatchObject({ usado_en: null, sufijo: 'abcdef01' });
    expect(esc.telegram.quitarTeclado).toHaveBeenLastCalledWith(CHAT, ENLACE);
  });
});

describe('C) Cancelar con un enlace vigente', () => {
  it('desde el mensaje del enlace: intento cancelado, enlace `cancelado`, ese mensaje queda sin botones (una sola edición)', async () => {
    const esc = montarEscenario();
    await manejarCallbackPago(esc.ctxDe(`pagar:${INTENTO}`), esc.deps);
    await manejarCallbackPago(ctxEn(esc, `cancelar:${INTENTO}`, ENLACE), esc.deps);
    expect(esc.db.filas('intentos_pago').find((f) => f.id === INTENTO)?.estado).toBe('cancelado');
    expect(verificaciones(esc.db)[0]).toMatchObject({ usado_en: AHORA.toISOString(), resultado: 'cancelado' });
    expect(esc.telegram.editar.mock.calls).toEqual([[CHAT, ENLACE, MENSAJE_PAGO_CANCELADO, undefined]]);
  });

  it('desde la propuesta (si no se le pudo quitar el teclado): también se edita el mensaje del enlace, sin botones', async () => {
    const esc = montarEscenario();
    esc.telegram.quitarTeclado.mockResolvedValueOnce(false);
    await manejarCallbackPago(esc.ctxDe(`pagar:${INTENTO}`), esc.deps);
    await manejarCallbackPago(esc.ctxDe(`cancelar:${INTENTO}`), esc.deps);
    expect(verificaciones(esc.db)[0]).toMatchObject({ resultado: 'cancelado' });
    const llamadas = esc.telegram.editar.mock.calls;
    expect(llamadas).toHaveLength(2);
    expect(llamadas[0]?.slice(0, 3)).toEqual([CHAT, PROPUESTA, MENSAJE_PAGO_CANCELADO]); // cancelarIntento
    expect(llamadas[1]).toEqual([CHAT, ENLACE, MENSAJE_PAGO_CANCELADO]); // sin teclado
  });

  it('si Telegram no acepta o lanza al editar el enlace: no lanza y el enlace queda cerrado', async () => {
    for (const modo of ['false', 'lanza'] as const) {
      errores.mockClear();
      const esc = montarEscenario();
      await emitirEnlace(esc.ctxDe(), INTENTO, esc.deps, null);
      esc.db.filas('intentos_pago').forEach((f) => {
        if (f.id === INTENTO) f.estado = 'cancelado';
      });
      if (modo === 'false') esc.telegram.editar.mockResolvedValueOnce(false);
      else esc.telegram.editar.mockRejectedValueOnce(Object.assign(new Error('x'), { name: 'ErrorTelegram' }));
      await expect(cerrarEnlacesDeCancelado(esc.ctxDe(`cancelar:${INTENTO}`), INTENTO, esc.deps)).resolves.toBeUndefined();
      expect(verificaciones(esc.db)[0]).toMatchObject({ resultado: 'cancelado' });
      expect(registros()).toContain(modo === 'false' ? 'no aceptó la edición' : '(ErrorTelegram)');
    }
  });

  it('un enlace en canje no se toca (el canje lo cierra); uno con reserva vencida sí', async () => {
    const esc = montarEscenario({ estado: 'cancelado' });
    const base = { duenoId: esc.llave.dueno_id, llaveId: esc.llave.id, intentoId: INTENTO, chatId: CHAT, sufijo: null, ahora: AHORA };
    await crearEnlace(esc.db as never, base);
    const fila = verificaciones(esc.db)[0];
    if (!fila) throw new Error('sin fila');
    fila.telegram_message_id = ENLACE;
    fila.en_uso_hasta = en(30).toISOString();
    await cerrarEnlacesDeCancelado(esc.ctxDe(`cancelar:${INTENTO}`), INTENTO, esc.deps);
    expect(fila).toMatchObject({ usado_en: null, resultado: null });
    expect(esc.telegram.editar).not.toHaveBeenCalled();
    fila.en_uso_hasta = en(-1).toISOString();
    await cerrarEnlacesDeCancelado(esc.ctxDe(`cancelar:${INTENTO}`), INTENTO, esc.deps);
    expect(fila).toMatchObject({ resultado: 'cancelado' });
    expect(esc.telegram.editar).toHaveBeenCalledWith(CHAT, ENLACE, MENSAJE_PAGO_CANCELADO);
  });

  it('si el intento no quedó cancelado (pagado, o de otra llave) no toca los enlaces', async () => {
    const esc = montarEscenario({ estado: 'pagado' });
    await crearEnlace(esc.db as never, {
      duenoId: esc.llave.dueno_id,
      llaveId: esc.llave.id,
      intentoId: INTENTO,
      chatId: CHAT,
      sufijo: null,
      ahora: AHORA,
    });
    await manejarCallbackPago(ctxEn(esc, `cancelar:${INTENTO}`, ENLACE), esc.deps);
    expect(esc.enviados.map((e) => e.texto)).toEqual([MENSAJE_YA_PAGADO]);
    expect(verificaciones(esc.db)[0]).toMatchObject({ usado_en: null, resultado: null });

    const otra = montarEscenario({ estado: 'cancelado', llave: { id: '44444444-4444-4444-8444-444444444444' } });
    await crearEnlace(otra.db as never, {
      duenoId: otra.llave.dueno_id,
      llaveId: '11111111-1111-4111-8111-111111111111',
      intentoId: INTENTO,
      chatId: CHAT,
      sufijo: null,
      ahora: AHORA,
    });
    await cerrarEnlacesDeCancelado(otra.ctxDe(`cancelar:${INTENTO}`), INTENTO, otra.deps);
    expect(verificaciones(otra.db)[0]).toMatchObject({ usado_en: null, resultado: null });
  });

  it('con el interruptor apagado, Cancelar no toca verificaciones_pago', async () => {
    vi.stubEnv('VERIFICACION_SIMULADA', '');
    const esc = montarEscenario();
    await crearEnlace(esc.db as never, {
      duenoId: esc.llave.dueno_id,
      llaveId: esc.llave.id,
      intentoId: INTENTO,
      chatId: CHAT,
      sufijo: null,
      ahora: AHORA,
    });
    const antes = esc.db.escrituras.filter((e) => e.tabla === 'verificaciones_pago').length;
    await manejarCallbackPago(esc.ctxDe(`cancelar:${INTENTO}`), esc.deps);
    expect(esc.db.filas('intentos_pago').find((f) => f.id === INTENTO)?.estado).toBe('cancelado');
    expect(esc.db.escrituras.filter((e) => e.tabla === 'verificaciones_pago')).toHaveLength(antes);
    expect(verificaciones(esc.db)[0]).toMatchObject({ usado_en: null, resultado: null });
  });
});

describe('D) "Pedir otro enlace" y envío fallido', () => {
  /** Mensajes enviados con botones a los que no se les quitó el teclado (ids desde 500, en orden). */
  function conBotonesVivos(esc: ReturnType<typeof montarEscenario>): number[] {
    const quitados = new Set(esc.telegram.quitarTeclado.mock.calls.map((c) => c[1]));
    return esc.enviados.flatMap((m, i) => (m.botones !== undefined && !quitados.has(ENLACE + i) ? [ENLACE + i] : []));
  }

  it('fila 1 = [Confirmar que soy yo]; fila 2 = [Pedir otro enlace (pagar:<id>)] [Cancelar]; todo callback ≤ 64 bytes', async () => {
    const esc = montarEscenario();
    await manejarCallbackPago(esc.ctxDe(`pagar:${INTENTO}`), esc.deps);
    const botones = esc.enviados[0]?.botones;
    expect(botones?.map((f) => f.map((b) => b.texto))).toEqual([['Confirmar que soy yo'], ['Pedir otro enlace', 'Cancelar']]);
    expect(botones?.[1]?.[0]).toEqual({ texto: 'Pedir otro enlace', datos: `pagar:${INTENTO}` });
    // Con cotización (tras recotizar), el botón conserva el sufijo con que se emitió.
    await emitirEnlace(ctxEn(esc, `pagar:${INTENTO}:abcdef01`, ENLACE), INTENTO, esc.deps, 'abcdef01');
    expect(esc.enviados[1]?.botones?.[1]?.[0]).toEqual({ texto: 'Pedir otro enlace', datos: `pagar:${INTENTO}:abcdef01` });
    for (const m of esc.enviados) {
      for (const b of m.botones?.flat() ?? []) {
        if (b.datos !== undefined) expect(Buffer.byteLength(b.datos, 'utf8')).toBeLessThanOrEqual(64);
      }
    }
  });

  it('tocarlo en el mensaje del enlace (dentro de 5 s): enlace nuevo en mensaje nuevo, el anterior `reemplazado` y sin teclado', async () => {
    const esc = montarEscenario();
    await manejarCallbackPago(esc.ctxDe(`pagar:${INTENTO}`), esc.deps);
    const urlA = urlDe(esc.enviados[0]?.botones);
    await manejarCallbackPago(ctxEn(esc, `pagar:${INTENTO}`, ENLACE), { ...esc.deps, ahora: () => en(1) });
    expect(esc.enviados).toHaveLength(2);
    const urlB = urlDe(esc.enviados[1]?.botones);
    expect(urlB).not.toBe(urlA);
    const [a, b] = verificaciones(esc.db);
    expect(a).toMatchObject({ resultado: 'reemplazado', telegram_message_id: ENLACE });
    expect(b).toMatchObject({ usado_en: null, telegram_message_id: ENLACE + 1 });
    expect(esc.telegram.quitarTeclado).toHaveBeenLastCalledWith(CHAT, ENLACE);
    expect(esc.telegram.editar.mock.calls).toEqual([[CHAT, ENLACE, 'Este enlace ya no sirve. Usa el mensaje más reciente.']]);
    expect(conBotonesVivos(esc)).toEqual([ENLACE + 1]);
    for (const secreto of [urlA, urlB, String(a?.token_hash), String(b?.token_hash)]) expect(registros()).not.toContain(secreto);
  });

  it('toques repetidos no acumulan mensajes con botones vivos', async () => {
    const esc = montarEscenario();
    await manejarCallbackPago(esc.ctxDe(`pagar:${INTENTO}`), esc.deps); // 500
    // Doble toque a "Pedir otro enlace" en 500: un solo enlace nuevo (501).
    await manejarCallbackPago(ctxEn(esc, `pagar:${INTENTO}`, ENLACE), { ...esc.deps, ahora: () => en(1) });
    await manejarCallbackPago(ctxEn(esc, `pagar:${INTENTO}`, ENLACE), { ...esc.deps, ahora: () => en(1) });
    expect(esc.enviados).toHaveLength(2);
    // Más tarde, desde 501 (502) y otra vez desde la propuesta vieja (503).
    await manejarCallbackPago(ctxEn(esc, `pagar:${INTENTO}`, ENLACE + 1), { ...esc.deps, ahora: () => en(20) });
    await manejarCallbackPago(esc.ctxDe(`pagar:${INTENTO}`), { ...esc.deps, ahora: () => en(40) });
    expect(esc.enviados).toHaveLength(4);
    const vigentes = verificaciones(esc.db).filter((f) => f.usado_en === null);
    expect(vigentes.map((f) => f.telegram_message_id)).toEqual([ENLACE + 3]);
    expect(conBotonesVivos(esc)).toEqual([ENLACE + 3]);
  });

  it('dos emisiones simultáneas (la segunda mientras la primera se envía): solo el último mensaje queda con botones', async () => {
    const esc = montarEscenario();
    const original = esc.telegram.enviar.getMockImplementation();
    if (!original) throw new Error('sin implementación');
    esc.telegram.enviar.mockImplementationOnce(async (chatId, texto, botones) => {
      await original(chatId, texto, botones); // 500 llega a Telegram...
      await emitirEnlace(esc.ctxDe(), INTENTO, esc.deps, null); // ...y entra otro toque antes de guardar su mensaje (501)
      return { messageId: ENLACE };
    });
    await emitirEnlace(esc.ctxDe(), INTENTO, esc.deps, null);
    const [a, b] = verificaciones(esc.db);
    expect(a).toMatchObject({ resultado: 'reemplazado', telegram_message_id: ENLACE });
    expect(b).toMatchObject({ usado_en: null, telegram_message_id: ENLACE + 1 });
    expect(esc.telegram.quitarTeclado).toHaveBeenCalledWith(CHAT, ENLACE);
    expect(conBotonesVivos(esc)).toEqual([ENLACE + 1]);
  });

  it('aprobado_excepcion con el enlace vencido: "Pedir otro enlace" emite uno nuevo', async () => {
    const esc = montarEscenario({ estado: 'aprobado_excepcion' });
    await manejarCallbackPago(esc.ctxDe(`pagar:${INTENTO}`), esc.deps);
    await manejarCallbackPago(ctxEn(esc, `pagar:${INTENTO}`, ENLACE), { ...esc.deps, ahora: () => en(601) });
    expect(esc.enviados).toHaveLength(2);
    expect(urlDe(esc.enviados[1]?.botones)).toMatch(/\/verificar#[A-Za-z0-9_-]{43}$/);
    const [a, b] = verificaciones(esc.db);
    expect(a).toMatchObject({ resultado: 'reemplazado' });
    expect(b).toMatchObject({ usado_en: null, expira_en: en(601 + 600).toISOString() });
    expect(conBotonesVivos(esc)).toEqual([ENLACE + 1]);
  });

  it('envío fallido → reintento inmediato: se emite de nuevo y la persona recibe el enlace', async () => {
    const esc = montarEscenario();
    const original = esc.telegram.enviar.getMockImplementation();
    if (!original) throw new Error('sin implementación');
    esc.telegram.enviar.mockImplementationOnce(async (chatId, texto, botones) => {
      await original(chatId, texto, botones);
      return null; // Telegram no aceptó el mensaje del enlace
    });
    await manejarCallbackPago(esc.ctxDe(`pagar:${INTENTO}`), esc.deps);
    expect(esc.telegram.quitarTeclado).not.toHaveBeenCalled(); // la propuesta conserva Pagar
    expect(verificaciones(esc.db)[0]?.telegram_message_id ?? null).toBeNull();
    // Reintento en el mismo instante (dentro de la ventana de 5 s).
    await manejarCallbackPago(esc.ctxDe(`pagar:${INTENTO}`), esc.deps);
    expect(urlDe(esc.enviados.at(-1)?.botones)).toMatch(/\/verificar#[A-Za-z0-9_-]{43}$/);
    const [a, b] = verificaciones(esc.db);
    expect(a).toMatchObject({ resultado: 'reemplazado' });
    expect(b).toMatchObject({ usado_en: null });
    expect(b?.telegram_message_id).toEqual(expect.any(Number));
    expect(esc.telegram.quitarTeclado).toHaveBeenCalledWith(CHAT, PROPUESTA);
    expect(esc.db.filas('auditoria').filter((f) => f.evento === 'verificacion_emitida')).toHaveLength(1);
  });
});
