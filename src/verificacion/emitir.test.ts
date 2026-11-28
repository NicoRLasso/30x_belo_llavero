import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EstadoIntento } from '@/datos/tipos-db';
import {
  mensajeLlaveCongelada,
  MENSAJE_BOTON_INVALIDO,
  MENSAJE_PAGO_FALLIDO,
  MENSAJE_YA_PAGADO,
} from '@/telegram/plantillas/pago';

vi.mock('server-only', () => ({}));

const espias = vi.hoisted(() => ({ registrar: vi.fn() }));
vi.mock('@/datos/auditoria', async (original) => {
  const real = await original<typeof import('@/datos/auditoria')>();
  espias.registrar.mockImplementation(real.registrar);
  return { ...real, registrar: espias.registrar };
});

const { emitirEnlace, origenApp } = await import('./emitir');
const { hashDeToken } = await import('./tokens');
const { CHAT, DUENO_B, INTENTO, INTENTO_B, LLAVE_B, montarEscenario, verificaciones, AHORA } = await import(
  './testing/escenario'
);

const URL_ENLACE = /^https:\/\/[^/]+\/verificar#[A-Za-z0-9_-]{43}$/;

let errores: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.stubEnv('APP_URL', 'https://belo-llavero.example');
  errores = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  espias.registrar.mockClear();
});
afterEach(() => {
  vi.unstubAllEnvs();
  errores.mockRestore();
});

function urlDelBoton(enviados: { botones?: { url?: string }[][] }[]): string {
  const url = enviados.at(-1)?.botones?.[0]?.[0]?.url;
  if (url === undefined) throw new Error('sin botón con url');
  return url;
}

describe('emitirEnlace: camino feliz', () => {
  it('crea la fila, manda un mensaje NUEVO con el botón URL y guarda su message_id', async () => {
    const { db, deps, enviados, ctxDe, telegram } = montarEscenario();
    await emitirEnlace(ctxDe(), INTENTO, deps, null);

    const filas = verificaciones(db);
    expect(filas).toHaveLength(1);
    const fila = filas[0];
    expect(fila?.token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(fila?.sufijo).toBeNull();
    expect(fila?.expira_en).toBe(new Date(AHORA.getTime() + 600_000).toISOString());
    expect(fila?.chat_id).toBe(CHAT);

    expect(telegram.editar).not.toHaveBeenCalled();
    expect(enviados).toHaveLength(1);
    const m = enviados[0];
    expect(m?.chatId).toBe(CHAT);
    expect(m?.texto).toBe(
      'Para pagar $35.000 en Tienda Don Jose, confirma que eres tú. Toca el botón: se abre una página y vuelves aquí. El enlace sirve 10 minutos y una sola vez.',
    );
    expect(m?.botones).toHaveLength(2); // fila 1: el enlace; fila 2: Pedir otro enlace y Cancelar
    const boton = m?.botones?.[0]?.[0];
    expect(boton && Object.keys(boton).sort()).toEqual(['texto', 'url']);
    expect(boton?.texto).toBe('Confirmar que soy yo');
    const url = urlDelBoton(enviados);
    expect(url).toMatch(URL_ENLACE);
    expect(url.startsWith('https://belo-llavero.example/verificar#')).toBe(true);
    const token = url.slice(url.indexOf('#') + 1);
    expect(hashDeToken(token)).toBe(fila?.token_hash);
    expect(m?.texto).not.toContain(token);
    expect(fila?.telegram_message_id).toBe(500);
  });

  it('guarda el sufijo del botón tocado', async () => {
    const { db, deps, ctxDe } = montarEscenario();
    await emitirEnlace(ctxDe(), INTENTO, deps, '0a1b2c3d');
    expect(verificaciones(db)[0]?.sufijo).toBe('0a1b2c3d');
  });

  it('un intento aprobado_excepcion se emite igual que uno propuesto', async () => {
    const { db, deps, ctxDe, enviados } = montarEscenario({ estado: 'aprobado_excepcion' });
    await emitirEnlace(ctxDe(), INTENTO, deps, null);
    expect(verificaciones(db)).toHaveLength(1);
    expect(urlDelBoton(enviados)).toMatch(URL_ENLACE);
  });

  it('dos emisiones: la primera queda reemplazada y solo la segunda está vigente', async () => {
    const { db, deps, ctxDe, enviados } = montarEscenario();
    await emitirEnlace(ctxDe(), INTENTO, deps, null);
    // Fix S-166: dentro de 5 s es un doble toque y no se emite otro; la segunda va 6 s después.
    await emitirEnlace(ctxDe(), INTENTO, { ...deps, ahora: () => new Date(AHORA.getTime() + 6_000) }, null);
    const [a, b] = verificaciones(db);
    expect(a?.usado_en).not.toBeNull();
    expect(a?.resultado).toBe('reemplazado');
    expect(b?.usado_en).toBeNull();
    // Cada enlace lleva su propio token.
    expect(enviados[0]?.botones?.[0]?.[0]?.url).not.toBe(enviados[1]?.botones?.[0]?.[0]?.url);
  });

  it('una fila del mismo intento en canje (en_uso_hasta > ahora) no se marca reemplazada', async () => {
    const { db, deps, ctxDe } = montarEscenario();
    await emitirEnlace(ctxDe(), INTENTO, deps, null);
    const primera = verificaciones(db)[0];
    if (!primera) throw new Error('sin fila');
    primera.en_uso_hasta = new Date(AHORA.getTime() + 20_000).toISOString();
    await emitirEnlace(ctxDe(), INTENTO, deps, null);
    expect(verificaciones(db)[0]).toMatchObject({ usado_en: null, resultado: null });
    expect(verificaciones(db)).toHaveLength(2);
  });

  it('audita verificacion_emitida solo con el intentoId', async () => {
    const { db, deps, ctxDe } = montarEscenario();
    await emitirEnlace(ctxDe(), INTENTO, deps, null);
    expect(espias.registrar).toHaveBeenCalledOnce();
    expect(espias.registrar.mock.calls[0]?.[0]).toEqual({
      duenoId: '22222222-2222-4222-8222-222222222222',
      llaveId: '11111111-1111-4111-8111-111111111111',
      actor: 'persona',
      evento: 'verificacion_emitida',
      datos: { intentoId: INTENTO },
    });
    expect(db.filas('auditoria')).toHaveLength(1);
  });

  it('acepta http://localhost fuera de producción y quita la barra final', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('APP_URL', 'http://localhost:3000/');
    expect(origenApp()).toBe('http://localhost:3000');
    vi.stubEnv('APP_URL', 'https://belo-llavero.example/');
    expect(origenApp()).toBe('https://belo-llavero.example');
  });
});

describe('emitirEnlace: no se emite', () => {
  async function sinFila(
    opc: Parameters<typeof montarEscenario>[0],
    intentoId: string,
    esperado: string,
    ctxCambio?: (c: ReturnType<ReturnType<typeof montarEscenario>['ctxDe']>) => void,
  ) {
    const esc = montarEscenario(opc);
    const ctx = esc.ctxDe();
    ctxCambio?.(ctx);
    await emitirEnlace(ctx, intentoId, esc.deps, null);
    expect(verificaciones(esc.db)).toHaveLength(0);
    expect(esc.enviados.map((e) => e.texto)).toEqual([esperado]);
    expect(esc.enviados[0]?.botones).toBeUndefined();
    expect(espias.registrar).not.toHaveBeenCalled();
  }

  it('intento de otra llave y de otro espacio → botón inválido', async () => {
    await sinFila({}, INTENTO_B, MENSAJE_BOTON_INVALIDO);
  });

  it('intento inexistente o id que no es uuid → botón inválido', async () => {
    await sinFila({}, '88888888-8888-4888-8888-888888888888', MENSAJE_BOTON_INVALIDO);
    await sinFila({}, 'no-es-uuid', MENSAJE_BOTON_INVALIDO);
  });

  it('la llave del contexto no es la del chat → botón inválido', async () => {
    await sinFila({}, INTENTO, MENSAJE_BOTON_INVALIDO, (c) => {
      (c as { chatId: number }).chatId = CHAT + 1;
    });
    await sinFila({}, INTENTO, MENSAJE_BOTON_INVALIDO, (c) => {
      (c as { llave: null }).llave = null;
    });
  });

  it('una llave de otro espacio que pide el intento de este → botón inválido', async () => {
    await sinFila({ llave: { id: LLAVE_B, dueno_id: DUENO_B } }, INTENTO, MENSAJE_BOTON_INVALIDO);
  });

  it('intento pagado → ya pagado', async () => {
    await sinFila({ estado: 'pagado' }, INTENTO, MENSAJE_YA_PAGADO);
  });

  it.each<EstadoIntento>(['cancelado', 'bloqueado', 'en_excepcion'])('intento %s → botón inválido', async (estado) => {
    await sinFila({ estado }, INTENTO, MENSAJE_BOTON_INVALIDO);
  });

  it('llave congelada → mensaje de llave congelada con el nombre del dueño', async () => {
    await sinFila({ llave: { estado: 'congelada' } }, INTENTO, mensajeLlaveCongelada('Camilo'));
  });

  it.each([
    ['sin definir', undefined],
    ['vacía', ''],
    ['http pública', 'http://belo-llavero.example'],
    ['javascript:', 'javascript:alert(1)'],
    ['con ruta', 'https://belo-llavero.example/otra'],
    ['con usuario', 'https://u:p@belo-llavero.example'],
  ])('APP_URL %s → pago fallido, sin fila', async (_n, valor) => {
    vi.stubEnv('APP_URL', valor);
    await sinFila({}, INTENTO, MENSAJE_PAGO_FALLIDO);
  });

  it('http://localhost en producción no sirve', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('APP_URL', 'http://localhost:3000');
    await sinFila({}, INTENTO, MENSAJE_PAGO_FALLIDO);
  });

  it('un fallo de la base no lanza: responde pago fallido', async () => {
    const esc = montarEscenario();
    const db = esc.deps.db as unknown as { from: (t: string) => unknown };
    const original = db.from.bind(db);
    db.from = (t: string) => {
      if (t === 'verificaciones_pago') throw new Error('caída');
      return original(t);
    };
    await expect(emitirEnlace(esc.ctxDe(), INTENTO, esc.deps, null)).resolves.toBeUndefined();
    expect(esc.enviados.map((e) => e.texto)).toEqual([MENSAJE_PAGO_FALLIDO]);
  });
});

describe('emitirEnlace: nada registra el token, el hash ni la URL', () => {
  it('console.error y registrar no los contienen, tampoco cuando Telegram falla', async () => {
    for (const enviarFalla of [false, true]) {
      errores.mockClear();
      espias.registrar.mockClear();
      const { db, deps, ctxDe, telegram } = montarEscenario({ enviarFalla });
      await emitirEnlace(ctxDe(), INTENTO, deps, null);
      const fila = verificaciones(db)[0];
      const botones = telegram.enviar.mock.calls[0]?.[2];
      const url = botones?.[0]?.[0]?.url ?? '';
      const token = url.slice(url.indexOf('#') + 1);
      expect(token).toHaveLength(43);
      const registrado = JSON.stringify([errores.mock.calls, espias.registrar.mock.calls, db.filas('auditoria')]);
      for (const secreto of [token, url, String(fila?.token_hash)]) expect(registrado).not.toContain(secreto);
      if (enviarFalla) {
        expect(fila?.telegram_message_id).toBeNull();
        expect(errores.mock.calls.flat().join(' ')).toContain('Telegram no aceptó');
      }
    }
  });
});

describe('emitirEnlace: si Telegram no acepta el mensaje del enlace (revisión de seguridad C1)', () => {
  it('avisa pago fallido y NO audita verificacion_emitida', async () => {
    const { db, deps, ctxDe, enviados } = montarEscenario({ enviarFalla: true });
    await emitirEnlace(ctxDe(), INTENTO, deps, null);
    expect(enviados.map((e) => e.texto).at(-1)).toBe(MENSAJE_PAGO_FALLIDO);
    expect(enviados).toHaveLength(2);
    expect(espias.registrar).not.toHaveBeenCalled();
    expect(db.filas('auditoria').filter((f) => f.evento === 'verificacion_emitida')).toEqual([]);
  });
});
