import { beforeEach, describe, expect, it, vi } from 'vitest';
import { calcularConversion } from '@/belo/calculo';
import { ErrorAlmacenBelo, ErrorPago } from '@/belo/supabase';
import { ErrorBelo, type Swap } from '@/belo/gateway';
import type { ClienteAdmin } from '@/datos/admin';
import type { Llave } from '@/datos/llaves';
import type { EstadoLlave } from '@/dominio/tipos';
import type { Boton } from '@/telegram/cliente';
import type { ContextoBot, TelegramTolerante } from '@/telegram/contexto';

vi.mock('server-only', () => ({}));

interface FilaIntento {
  id: string;
  dueno_id: string;
  llave_id: string;
  estado: string;
  swap_id: string | null;
  monto_cop: number;
  comercio_nombre: string;
  comercio_ciudad: string;
  comercio_llave: string;
  categoria: string;
  qr_trxid: string | null;
  telegram_message_id: number | null;
  decision: unknown;
}

const m = vi.hoisted(() => ({
  intentos: new Map<string, FilaIntento>(),
  swaps: new Map<string, { id: string; vence_en: string; estado: string }>(),
  estado: vi.fn(),
  llave: vi.fn(),
  registrar: vi.fn(),
  obtenerBelo: vi.fn(),
}));

vi.mock('@/belo', () => ({ obtenerBelo: m.obtenerBelo }));
vi.mock('@/datos/auditoria', () => ({ registrar: m.registrar }));
vi.mock('@/datos/llaves', async (original) => ({
  ...(await original<typeof import('@/datos/llaves')>()),
  estadoDeLlave: m.estado,
  llavePorId: m.llave,
}));
vi.mock('@/datos/intentos', () => ({
  nombreDeDueno: async () => 'Camilo',
  intentoPorId: async (_db: unknown, id: string, llaveId?: string) => {
    const f = m.intentos.get(id);
    if (!f || (llaveId !== undefined && f.llave_id !== llaveId)) return null;
    return { ...f };
  },
  actualizarIntento: async (
    _db: unknown,
    id: string,
    c: { estado?: string; swapId?: string | null },
    desde?: readonly string[],
  ) => {
    const f = m.intentos.get(id);
    if (!f || (desde && !desde.includes(f.estado))) return null;
    if (c.estado !== undefined) f.estado = c.estado;
    if (c.swapId !== undefined) f.swap_id = c.swapId;
    return { ...f };
  },
}));

const { claveDePago, confirmarPago, cancelarIntento, sufijoDeSwap } = await import('./confirmar');

const LLAVE_ID = '11111111-1111-4111-8111-111111111111';
const DUENO_ID = '22222222-2222-4222-8222-222222222222';
const INTENTO_ID = '33333333-3333-4333-8333-333333333333';
const OTRA_LLAVE_ID = '44444444-4444-4444-8444-444444444444';
const CHAT = 990000001;
const T0 = new Date('2026-11-28T15:00:00Z');

const GLORIA: Llave = {
  id: LLAVE_ID,
  dueno_id: DUENO_ID,
  nombre: 'Gloria',
  relacion: 'madre',
  ciudad: 'Pereira',
  estado: 'activa',
  telegram_chat_id: CHAT,
  periodo: 'mensual',
  cupo_cop: 800_000,
  tope_pago_cop: 150_000,
  categorias: ['mercado', 'salud', 'servicios'],
  max_pagos_dia: 5,
  nota_estado: null,
  creado_en: '2026-11-28T00:00:00Z',
};

const ESTADO: EstadoLlave = {
  estado: 'activa',
  gastadoPeriodoCop: 372_000,
  pagosHoy: 0,
  comerciosPagados: ['DEMO0000001'],
};

let reloj = T0;
let contadorSwaps = 0;
let gastado = 372_000;
let alLeerSwap: (() => void) | null = null;

function nuevoSwap(montoCop: number, desde: Date): Swap {
  const c = calcularConversion(montoCop, 3630.89, 0.01);
  contadorSwaps += 1;
  const swap: Swap = {
    id: `${String(contadorSwaps).padStart(8, 'a')}-aaaa-4aaa-8aaa-aaaaaaaaaaaa`,
    duenoId: DUENO_ID,
    llaveId: LLAVE_ID,
    montoCop,
    usdcMicro: c.usdcMicro,
    tasaReferencia: 3630.89,
    tasaAplicada: c.tasaAplicada,
    spread: 0.01,
    fuenteTasa: 'prueba',
    creadoEn: desde.toISOString(),
    venceEn: new Date(desde.getTime() + 40_000).toISOString(),
    estado: 'cotizado',
  };
  m.swaps.set(swap.id, { id: swap.id, vence_en: swap.venceEn, estado: 'cotizado' });
  return swap;
}

function sembrarIntento(extra: Partial<FilaIntento> = {}, monto = 35_000): FilaIntento {
  const swap = nuevoSwap(monto, T0);
  const f: FilaIntento = {
    id: INTENTO_ID,
    dueno_id: DUENO_ID,
    llave_id: LLAVE_ID,
    estado: 'propuesto',
    swap_id: swap.id,
    monto_cop: monto,
    comercio_nombre: 'TIENDA DON JOSE',
    comercio_ciudad: 'PEREIRA',
    comercio_llave: 'DEMO0000001',
    categoria: 'mercado',
    qr_trxid: null,
    telegram_message_id: 100,
    decision: { tipo: 'permitido', avisos: [] },
    ...extra,
  };
  m.intentos.set(f.id, f);
  return f;
}

/** Simula la atomicidad de belo_ejecutar_pago: la primera llamada paga, las demás devuelven lo guardado. */
function fakeBelo() {
  const movimientos: { id: string; clave: string; intentoId: string }[] = [];
  const ejecutar = vi.fn(async (p: { intentoId: string; swapId: string; claveIdempotencia: string }) => {
    const previo = movimientos.find((x) => x.clave === p.claveIdempotencia);
    const intento = m.intentos.get(p.intentoId);
    if (!intento) throw new ErrorPago('INTENTO_INVALIDO', 'x');
    const swap = m.swaps.get(p.swapId);
    if (previo) return respuesta(intento, previo.id, true);
    if (!swap || swap.estado !== 'cotizado') throw new ErrorBelo('COTIZACION_USADA', 'x');
    if (reloj.getTime() >= Date.parse(swap.vence_en)) throw new ErrorBelo('COTIZACION_VENCIDA', 'x');
    const mov = { id: `bbbbbbbb-bbbb-4bbb-8bbb-${String(movimientos.length + 1).padStart(12, '0')}`, clave: p.claveIdempotencia, intentoId: p.intentoId };
    movimientos.push(mov);
    swap.estado = 'usado';
    intento.estado = 'pagado';
    gastado += intento.monto_cop;
    return respuesta(intento, mov.id, false);
  });
  const cotizar = vi.fn(async ({ montoCop }: { montoCop: number }) => nuevoSwap(montoCop, reloj));
  return { belo: { swaps: { cotizar }, pagos: { ejecutar } }, ejecutar, cotizar, movimientos };
}

function respuesta(intento: FilaIntento, movId: string, repetido: boolean) {
  const swap = m.swaps.get(intento.swap_id ?? '');
  void swap;
  const c = calcularConversion(intento.monto_cop, 3630.89, 0.01);
  return {
    pago: {
      id: 'cccccccc-cccc-4ccc-8ccc-000000000001',
      intentoId: intento.id,
      swapId: intento.swap_id ?? '',
      comercioLlave: intento.comercio_llave,
      montoCop: intento.monto_cop,
      qrTrxid: null,
      creadoEn: reloj.toISOString(),
    },
    usdcMicro: c.usdcMicro,
    tasaAplicada: c.tasaAplicada,
    costoConversionCop: c.costoConversionCop,
    repetido,
    movimiento: { id: movId, comercioNuevo: false, excepcionId: null, creadoEn: reloj.toISOString() },
  };
}

function fakeTelegram() {
  const enviados: { texto: string; botones?: Boton[][] }[] = [];
  const editados: { messageId: number; texto: string; botones?: Boton[][] }[] = [];
  const telegram: TelegramTolerante = {
    enviar: async (_c, texto, botones) => {
      enviados.push({ texto, ...(botones ? { botones } : {}) });
      return { messageId: 200 + enviados.length };
    },
    editar: async (_c, messageId, texto, botones) => {
      editados.push({ messageId, texto, ...(botones ? { botones } : {}) });
      return true;
    },
    responderCallback: async () => true,
  };
  return { telegram, enviados, editados };
}

function ctxDe(opciones: { llave?: Llave | null; chatId?: number } = {}): ContextoBot {
  const llave = opciones.llave === undefined ? GLORIA : opciones.llave;
  return {
    chatId: opciones.chatId ?? CHAT,
    llave,
    mensaje: { message_id: 100 },
    callback: { id: 'cb1', data: `pagar:${INTENTO_ID}` },
    datosCallback: INTENTO_ID,
  } as unknown as ContextoBot;
}

function montar() {
  const tg = fakeTelegram();
  const b = fakeBelo();
  const deps = { telegram: tg.telegram, ahora: () => reloj, db: fakeDb(), belo: b.belo };
  return { ...tg, ...b, deps };
}

function fakeDb(): ClienteAdmin {
  const from = (tabla: string) => {
    if (tabla === 'intentos_pago') {
      // update(...).eq('id').in('estado').(eq|is)('swap_id').select('id'): comparar y cambiar.
      return {
        update: (cambios: { swap_id: string; decision: unknown }) => {
          const filtros: ((f: FilaIntento) => boolean)[] = [];
          const campo = (f: FilaIntento, col: string): unknown => (f as unknown as Record<string, unknown>)[col];
          const b = {
            eq: (col: string, v: string) => {
              filtros.push((f) => campo(f, col) === v);
              return b;
            },
            in: (col: string, vs: string[]) => {
              filtros.push((f) => vs.includes(String(campo(f, col))));
              return b;
            },
            is: (col: string, v: null) => {
              filtros.push((f) => campo(f, col) === v);
              return b;
            },
            select: async () => {
              const afectadas = [...m.intentos.values()].filter((f) => filtros.every((fn) => fn(f)));
              for (const f of afectadas) {
                f.swap_id = cambios.swap_id;
                f.decision = cambios.decision;
              }
              return { data: afectadas.map((f) => ({ id: f.id })), error: null };
            },
          };
          return b;
        },
      };
    }
    if (tabla !== 'belo_swaps') throw new Error(`tabla inesperada ${tabla}`);
    alLeerSwap?.();
    return {
      select: () => ({
        eq: (_col: string, id: string) => ({
          maybeSingle: async () => ({ data: m.swaps.get(id) ?? null, error: null }),
        }),
      }),
    };
  };
  return { from } as unknown as ClienteAdmin;
}

beforeEach(() => {
  m.intentos.clear();
  m.swaps.clear();
  vi.clearAllMocks();
  reloj = T0;
  contadorSwaps = 0;
  gastado = 372_000;
  alLeerSwap = null;
  m.llave.mockImplementation(async () => ({ ...GLORIA }));
  m.estado.mockImplementation(async (): Promise<EstadoLlave> => ({ ...ESTADO, gastadoPeriodoCop: gastado }));
  m.registrar.mockResolvedValue(true);
});

describe('claveDePago', () => {
  it('es determinista y solo depende del id del intento', () => {
    expect(claveDePago(INTENTO_ID)).toBe(`intento:${INTENTO_ID}`);
    expect(claveDePago(INTENTO_ID)).toBe(claveDePago(INTENTO_ID));
    expect(claveDePago(OTRA_LLAVE_ID)).not.toBe(claveDePago(INTENTO_ID));
  });
  it('rechaza lo que no sea un uuid', () => {
    expect(() => claveDePago('intento:1; drop')).toThrow();
    expect(() => claveDePago('')).toThrow();
  });
});

describe('confirmarPago: camino feliz', () => {
  it('a los 10 s paga una vez y edita el mensaje con el comprobante de la respuesta', async () => {
    sembrarIntento();
    const t = montar();
    reloj = new Date(T0.getTime() + 10_000);
    await confirmarPago(ctxDe(), INTENTO_ID, t.deps);
    expect(t.ejecutar).toHaveBeenCalledOnce();
    const entrada = t.ejecutar.mock.calls[0]?.[0];
    expect(entrada?.claveIdempotencia).toBe(`intento:${INTENTO_ID}`);
    expect(entrada?.intentoId).toBe(INTENTO_ID);
    expect(t.movimientos).toHaveLength(1);
    expect(m.intentos.get(INTENTO_ID)?.estado).toBe('pagado');
    expect(t.editados).toHaveLength(1);
    expect(t.editados[0]?.texto).toBe(
      'Listo. Pagaste $35.000 en Tienda Don Jose. Pago simulado · comprobante bbbbbbbb.',
    );
    expect(t.editados[0]?.botones).toBeUndefined();
    expect(t.enviados.map((x) => x.texto)).toEqual(['Te quedan $393.000 de $800.000 este mes.']);
    expect(m.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ evento: 'pago_ejecutado', llaveId: LLAVE_ID }),
      expect.anything(),
    );
  });

  it('a los 41 s recotiza con swap nuevo y sin pagar; al confirmar otra vez, paga', async () => {
    const f = sembrarIntento();
    const swapViejo = f.swap_id;
    const t = montar();
    reloj = new Date(T0.getTime() + 41_000);
    await confirmarPago(ctxDe(), INTENTO_ID, t.deps);
    expect(t.ejecutar).not.toHaveBeenCalled();
    expect(t.cotizar).toHaveBeenCalledOnce();
    expect(f.swap_id).not.toBe(swapViejo);
    expect(f.estado).toBe('propuesto');
    // 15:00:41 UTC = 10:00:41 en Colombia: la hora de la cotización nueva, con segundos.
    expect(t.editados[0]?.texto).toBe(
      [
        'Comercio: Tienda Don Jose, Pereira (Mercado)',
        'Valor: $35.000',
        'Actualicé la cotización (10:00:41). Toca Pagar para confirmar.',
      ].join('\n'),
    );
    expect(t.editados[0]?.botones?.flat().map((b) => b.datos)).toEqual([
      `pagar:${INTENTO_ID}:${(f.swap_id ?? '').slice(0, 8)}`,
      `cancelar:${INTENTO_ID}`,
    ]);
    expect(t.movimientos).toHaveLength(0);

    reloj = new Date(T0.getTime() + 41_000 + 5_000);
    await confirmarPago(ctxDe(), INTENTO_ID, t.deps, (f.swap_id ?? '').slice(0, 8));
    expect(t.ejecutar).toHaveBeenCalledOnce();
    expect(t.ejecutar.mock.calls[0]?.[0].swapId).toBe(f.swap_id);
    expect(t.movimientos).toHaveLength(1);
    expect(t.editados[1]?.texto).toMatch(/^Listo\. Pagaste \$35\.000/);
  });

  it('si la cotización vence en la carrera (la función dice COTIZACION_VENCIDA) recotiza sin pagar', async () => {
    sembrarIntento();
    const t = montar();
    t.ejecutar.mockRejectedValueOnce(new ErrorBelo('COTIZACION_VENCIDA', 'x'));
    await confirmarPago(ctxDe(), INTENTO_ID, t.deps);
    expect(t.cotizar).toHaveBeenCalledOnce();
    expect(t.movimientos).toHaveLength(0);
    expect(t.editados[0]?.texto).toContain('Actualicé la cotización (');
  });

  it('recotización de un valor escrito: sigue resaltado y en palabras; número = palabras = intento', async () => {
    const f = sembrarIntento({ decision: { tipo: 'permitido', avisos: [], montoEscrito: true } }, 18_500);
    const t = montar();
    reloj = new Date(T0.getTime() + 41_000);
    await confirmarPago(ctxDe(), INTENTO_ID, t.deps);
    expect(t.ejecutar).not.toHaveBeenCalled();
    expect(t.editados[0]?.texto).toBe(
      [
        'Comercio: Tienda Don Jose, Pereira (Mercado)',
        'VALOR QUE ESCRIBISTE: $18.500',
        '(dieciocho mil quinientos pesos)',
        'Actualicé la cotización (10:00:41). Toca Pagar para confirmar.',
      ].join('\n'),
    );
    expect(f.monto_cop).toBe(18_500);
    // La marca sobrevive a la recotización (y se sigue marcando como recotizado).
    expect(f.decision).toMatchObject({ montoEscrito: true, recotizado: true });
  });

  it('recotización de un QR con valor: formato "Valor"', async () => {
    sembrarIntento();
    const t = montar();
    reloj = new Date(T0.getTime() + 41_000);
    await confirmarPago(ctxDe(), INTENTO_ID, t.deps);
    expect(t.editados[0]?.texto).toContain('Valor: $35.000');
    expect(t.editados[0]?.texto).not.toContain('VALOR QUE ESCRIBISTE');
  });

  it('un intento antiguo sin la marca se trata como no escrito', async () => {
    sembrarIntento({ decision: { tipo: 'permitido', avisos: [] } }, 18_500);
    const t = montar();
    reloj = new Date(T0.getTime() + 41_000);
    await confirmarPago(ctxDe(), INTENTO_ID, t.deps);
    expect(t.editados[0]?.texto).toContain('Valor: $18.500');
    expect(t.editados[0]?.texto).not.toContain('VALOR QUE ESCRIBISTE');
  });
});

describe('confirmarPago: doble toque', () => {
  it('el mismo callback dos veces: un movimiento y "Este pago ya se hizo."', async () => {
    sembrarIntento();
    const t = montar();
    await confirmarPago(ctxDe(), INTENTO_ID, t.deps);
    await confirmarPago(ctxDe(), INTENTO_ID, t.deps);
    expect(t.movimientos).toHaveLength(1);
    expect(t.enviados.map((x) => x.texto)).toContain('Este pago ya se hizo.');
    expect(t.editados.filter((e) => e.texto.startsWith('Listo.'))).toHaveLength(1);
  });

  it('diez toques a la vez: un solo pago y un solo comprobante', async () => {
    sembrarIntento();
    const t = montar();
    await Promise.all(Array.from({ length: 10 }, () => confirmarPago(ctxDe(), INTENTO_ID, t.deps)));
    expect(t.movimientos).toHaveLength(1);
    const claves = new Set(t.ejecutar.mock.calls.map((c) => c[0].claveIdempotencia));
    expect(claves).toEqual(new Set([`intento:${INTENTO_ID}`]));
    const todos = [...t.editados.map((e) => e.texto), ...t.enviados.map((e) => e.texto)];
    expect(todos.filter((x) => x.startsWith('Listo.'))).toHaveLength(1);
    expect(todos.filter((x) => x === 'Este pago ya se hizo.')).toHaveLength(9);
    expect(todos.filter((x) => x.startsWith('Te quedan'))).toHaveLength(1);
  });
});

describe('confirmarPago: el botón no sirve', () => {
  it.each(['cancelado', 'bloqueado', 'en_excepcion'])('intento %s: mensaje claro y sin pago', async (estado) => {
    sembrarIntento({ estado });
    const t = montar();
    await confirmarPago(ctxDe(), INTENTO_ID, t.deps);
    expect(t.ejecutar).not.toHaveBeenCalled();
    expect(t.enviados.map((x) => x.texto)).toEqual(['Ese botón ya no es válido.']);
  });

  it('intento ya pagado: "Este pago ya se hizo." sin volver a pagar', async () => {
    sembrarIntento({ estado: 'pagado' });
    const t = montar();
    await confirmarPago(ctxDe(), INTENTO_ID, t.deps);
    expect(t.ejecutar).not.toHaveBeenCalled();
    expect(t.enviados.map((x) => x.texto)).toEqual(['Este pago ya se hizo.']);
  });

  it('intento inexistente o id que no es uuid', async () => {
    const t = montar();
    await confirmarPago(ctxDe(), INTENTO_ID, t.deps);
    await confirmarPago(ctxDe(), "x'; drop table intentos_pago;--", t.deps);
    expect(t.ejecutar).not.toHaveBeenCalled();
    expect(t.enviados.map((x) => x.texto)).toEqual(['Ese botón ya no es válido.', 'Ese botón ya no es válido.']);
  });

  it('pagar:<id> de un intento de otra llave: sin pago y sin revelar datos', async () => {
    sembrarIntento({ llave_id: OTRA_LLAVE_ID });
    const t = montar();
    await confirmarPago(ctxDe(), INTENTO_ID, t.deps);
    expect(t.ejecutar).not.toHaveBeenCalled();
    expect(t.enviados).toHaveLength(1);
    expect(t.enviados[0]?.texto).toBe('Ese botón ya no es válido.');
    expect(t.editados).toHaveLength(0);
    expect(m.intentos.get(INTENTO_ID)?.estado).toBe('propuesto');
  });

  it('desde otro chat distinto del vinculado a la llave: sin pago', async () => {
    sembrarIntento();
    const t = montar();
    await confirmarPago(ctxDe({ chatId: 555 }), INTENTO_ID, t.deps);
    await confirmarPago(ctxDe({ llave: null }), INTENTO_ID, t.deps);
    expect(t.ejecutar).not.toHaveBeenCalled();
    expect(t.enviados.map((x) => x.texto)).toEqual(['Ese botón ya no es válido.', 'Ese botón ya no es válido.']);
  });
});

describe('confirmarPago: reglas revisadas de nuevo', () => {
  it('llave congelada entre la propuesta y el toque: no paga, explica y cancela', async () => {
    sembrarIntento();
    m.estado.mockResolvedValue({ ...ESTADO, estado: 'congelada' });
    const t = montar();
    await confirmarPago(ctxDe(), INTENTO_ID, t.deps);
    expect(t.ejecutar).not.toHaveBeenCalled();
    expect(t.editados[0]?.texto).toBe('Tu llave está congelada. Habla con Camilo.');
    expect(m.intentos.get(INTENTO_ID)?.estado).toBe('cancelado');
  });

  it('cupo agotado entre la propuesta y el toque: no paga y explica', async () => {
    sembrarIntento();
    gastado = 790_000;
    const t = montar();
    await confirmarPago(ctxDe(), INTENTO_ID, t.deps);
    expect(t.ejecutar).not.toHaveBeenCalled();
    expect(t.editados[0]?.texto).toContain('Este pago ya no se puede hacer.');
    expect(t.editados[0]?.texto).toContain('te quedan $10.000');
    expect(m.intentos.get(INTENTO_ID)?.estado).toBe('cancelado');
  });

  it('aprobado_excepcion que supera el tope: paga', async () => {
    sembrarIntento({ estado: 'aprobado_excepcion', monto_cop: 200_000 }, 200_000);
    const t = montar();
    await confirmarPago(ctxDe(), INTENTO_ID, t.deps);
    expect(t.ejecutar).toHaveBeenCalledOnce();
    expect(t.movimientos).toHaveLength(1);
    expect(t.editados[0]?.texto).toMatch(/^Listo\. Pagaste \$200\.000/);
  });

  it('propuesto que supera el tope (sin excepción): no paga', async () => {
    sembrarIntento({}, 200_000);
    const t = montar();
    await confirmarPago(ctxDe(), INTENTO_ID, t.deps);
    expect(t.ejecutar).not.toHaveBeenCalled();
  });
});

describe('confirmarPago: errores de la función de pago', () => {
  it('error interno: mensaje genérico sin datos internos y el intento sigue vivo', async () => {
    sembrarIntento();
    const t = montar();
    t.ejecutar.mockRejectedValueOnce(new ErrorAlmacenBelo('connection string postgres://secreto'));
    await confirmarPago(ctxDe(), INTENTO_ID, t.deps);
    const texto = t.enviados.map((x) => x.texto).join('\n');
    expect(texto).toBe('No pude completar el pago ahora. No se movió plata. Intenta de nuevo en un momento.');
    expect(texto).not.toContain('postgres');
    expect(m.intentos.get(INTENTO_ID)?.estado).toBe('propuesto');
  });

  it('SALDO_INSUFICIENTE: avisa con el nombre del dueño y cancela', async () => {
    sembrarIntento();
    const t = montar();
    t.ejecutar.mockRejectedValueOnce(new ErrorBelo('SALDO_INSUFICIENTE', 'x'));
    await confirmarPago(ctxDe(), INTENTO_ID, t.deps);
    expect(t.editados[0]?.texto).toBe('Camilo no tiene saldo suficiente ahora.');
    expect(m.intentos.get(INTENTO_ID)?.estado).toBe('cancelado');
  });

  it('QR_YA_PAGADO y SUPERA_CUPO', async () => {
    sembrarIntento();
    const t = montar();
    t.ejecutar.mockRejectedValueOnce(new ErrorBelo('QR_YA_PAGADO', 'x'));
    await confirmarPago(ctxDe(), INTENTO_ID, t.deps);
    expect(t.editados[0]?.texto).toBe('Ese QR ya se pagó.');
    sembrarIntento();
    t.ejecutar.mockRejectedValueOnce(new ErrorPago('SUPERA_CUPO', 'x'));
    await confirmarPago(ctxDe(), INTENTO_ID, t.deps);
    expect(t.editados[1]?.texto).toContain('Este pago ya no se puede hacer.');
  });

  it('si responder a Telegram falla (editar devuelve false), el comprobante se envía como mensaje nuevo', async () => {
    sembrarIntento();
    const t = montar();
    t.deps.telegram.editar = async () => false;
    await confirmarPago(ctxDe(), INTENTO_ID, t.deps);
    expect(t.enviados[0]?.texto).toMatch(/^Listo\. Pagaste/);
  });
});

describe('cancelarIntento', () => {
  it('cancela, edita el mensaje y un pagar posterior no paga', async () => {
    sembrarIntento();
    const t = montar();
    await cancelarIntento(ctxDe(), INTENTO_ID, t.deps);
    expect(m.intentos.get(INTENTO_ID)?.estado).toBe('cancelado');
    expect(t.editados[0]?.texto).toBe('Pago cancelado. No se movió plata.');
    await confirmarPago(ctxDe(), INTENTO_ID, t.deps);
    expect(t.ejecutar).not.toHaveBeenCalled();
    expect(t.enviados.map((x) => x.texto)).toEqual(['Ese botón ya no es válido.']);
  });

  it('de otra llave o inexistente: no cambia nada', async () => {
    sembrarIntento({ llave_id: OTRA_LLAVE_ID });
    const t = montar();
    await cancelarIntento(ctxDe(), INTENTO_ID, t.deps);
    expect(m.intentos.get(INTENTO_ID)?.estado).toBe('propuesto');
    expect(t.enviados.map((x) => x.texto)).toEqual(['Ese botón ya no es válido.']);
  });

  it('un intento pagado no se cancela', async () => {
    sembrarIntento({ estado: 'pagado' });
    const t = montar();
    await cancelarIntento(ctxDe(), INTENTO_ID, t.deps);
    expect(m.intentos.get(INTENTO_ID)?.estado).toBe('pagado');
    expect(t.enviados.map((x) => x.texto)).toEqual(['Este pago ya se hizo.']);
  });
});

describe('un toque solo paga con la cotización que mostraba su botón', () => {
  const MSG_TASA = 'La cotización se actualizó. Toca Pagar otra vez.';
  const sufijoActual = (): string => sufijoDeSwap(m.intentos.get(INTENTO_ID)?.swap_id ?? '');

  /** Intento con la cotización original ya vencida (41 s). */
  function vencido(extra: Partial<FilaIntento> = {}, monto = 35_000) {
    const f = sembrarIntento(extra, monto);
    const t = montar();
    reloj = new Date(T0.getTime() + 41_000);
    return { f, t };
  }

  it('reproducción: dos toques viejos seguidos sobre cotización vencida: 0 pagos, un swap nuevo; luego el sufijo correcto paga una vez', async () => {
    const { f, t } = vencido();
    const viejo = f.swap_id;
    await confirmarPago(ctxDe(), INTENTO_ID, t.deps);
    await confirmarPago(ctxDe(), INTENTO_ID, t.deps); // el MISMO botón viejo, sin sufijo
    expect(t.ejecutar).not.toHaveBeenCalled();
    expect(t.cotizar).toHaveBeenCalledOnce();
    expect(f.swap_id).not.toBe(viejo);
    expect(t.enviados.map((x) => x.texto)).toEqual([MSG_TASA]);
    const suf = sufijoActual();
    await confirmarPago(ctxDe(), INTENTO_ID, t.deps, suf);
    await confirmarPago(ctxDe(), INTENTO_ID, t.deps, suf);
    expect(t.movimientos).toHaveLength(1);
    expect(t.ejecutar.mock.calls[0]?.[0].claveIdempotencia).toBe(`intento:${INTENTO_ID}`);
  });

  it('botón sin sufijo tras una recotización con swap nuevo vigente: no paga ni crea otro swap', async () => {
    const { t } = vencido();
    await confirmarPago(ctxDe(), INTENTO_ID, t.deps);
    await confirmarPago(ctxDe(), INTENTO_ID, t.deps);
    expect(t.ejecutar).not.toHaveBeenCalled();
    expect(t.cotizar).toHaveBeenCalledOnce();
    expect(t.enviados.at(-1)?.texto).toBe(MSG_TASA);
  });

  it.each([
    ['equivocado', 'deadbeef'],
    ['mal formado', 'xyz'],
    ['en mayúsculas', 'ABCDEF12'],
    ['de 200 caracteres', 'a'.repeat(200)],
    ['con inyección', "'; drop table intentos_pago;--"],
  ])('sufijo %s: no paga y no revela nada', async (_n, suf) => {
    sembrarIntento();
    const t = montar();
    await confirmarPago(ctxDe(), INTENTO_ID, t.deps, suf);
    expect(t.ejecutar).not.toHaveBeenCalled();
    const texto = [...t.enviados, ...t.editados].map((x) => x.texto).join('\n');
    expect(texto).not.toContain('TIENDA');
    expect(texto).not.toContain('$35.000');
    expect(m.intentos.get(INTENTO_ID)?.estado).toBe('propuesto');
  });

  it('sufijo bien formado que no coincide: "La cotización se actualizó", sin pago', async () => {
    sembrarIntento();
    const t = montar();
    await confirmarPago(ctxDe(), INTENTO_ID, t.deps, 'deadbeef');
    expect(t.ejecutar).not.toHaveBeenCalled();
    expect(t.enviados.map((x) => x.texto)).toEqual([MSG_TASA]);
  });

  it('sufijo que coincide con swap vencido: recotiza con sufijo nuevo, sin pagar', async () => {
    const { t } = vencido();
    await confirmarPago(ctxDe(), INTENTO_ID, t.deps);
    const s1 = sufijoActual();
    reloj = new Date(reloj.getTime() + 41_000);
    await confirmarPago(ctxDe(), INTENTO_ID, t.deps, s1);
    expect(t.ejecutar).not.toHaveBeenCalled();
    expect(sufijoActual()).not.toBe(s1);
    expect(t.editados.at(-1)?.botones?.flat()[0]?.datos).toBe(`pagar:${INTENTO_ID}:${sufijoActual()}`);
  });

  it('10 toques a la vez sobre cotización vencida: una sola recotización gana y 0 pagos', async () => {
    const { f, t } = vencido();
    const viejo = f.swap_id;
    await Promise.all(Array.from({ length: 10 }, () => confirmarPago(ctxDe(), INTENTO_ID, t.deps)));
    expect(t.ejecutar).not.toHaveBeenCalled();
    expect(f.swap_id).not.toBe(viejo);
    const ediciones = t.editados.filter((e) => e.texto.includes('Actualicé la cotización'));
    expect(ediciones).toHaveLength(1);
    expect(ediciones[0]?.botones?.flat()[0]?.datos).toBe(`pagar:${INTENTO_ID}:${sufijoActual()}`);
  });

  it('sufijo correcto 10 veces a la vez: un solo pago', async () => {
    sembrarIntento();
    const t = montar();
    const suf = sufijoActual();
    await Promise.all(Array.from({ length: 10 }, () => confirmarPago(ctxDe(), INTENTO_ID, t.deps, suf)));
    expect(t.movimientos).toHaveLength(1);
  });

  it('aprobado_excepcion con swap vencido y botón sin sufijo: recotiza sin pagar; con sufijo paga una vez', async () => {
    const { t } = vencido({ estado: 'aprobado_excepcion', monto_cop: 200_000 }, 200_000);
    await confirmarPago(ctxDe(), INTENTO_ID, t.deps);
    expect(t.ejecutar).not.toHaveBeenCalled();
    expect(t.cotizar).toHaveBeenCalledOnce();
    const suf = sufijoActual();
    await confirmarPago(ctxDe(), INTENTO_ID, t.deps, suf);
    await confirmarPago(ctxDe(), INTENTO_ID, t.deps, suf);
    expect(t.movimientos).toHaveLength(1);
  });

  it('si el intento se pagó durante el toque, recotizar no crea swap: "Este pago ya se hizo."', async () => {
    const { f, t } = vencido();
    // El toque leyó el intento como propuesto y, antes de recotizar, otro toque lo pagó.
    alLeerSwap = () => {
      f.estado = 'pagado';
    };
    await confirmarPago(ctxDe(), INTENTO_ID, t.deps);
    expect(t.cotizar).not.toHaveBeenCalled();
    expect(t.enviados.map((x) => x.texto)).toEqual(['Este pago ya se hizo.']);
  });

  it('si cancelar gana la carrera, pagar responde botón no válido', async () => {
    sembrarIntento();
    const t = montar();
    t.ejecutar.mockImplementationOnce(async () => {
      const f = m.intentos.get(INTENTO_ID);
      if (f) f.estado = 'cancelado';
      throw new ErrorAlmacenBelo('x');
    });
    await confirmarPago(ctxDe(), INTENTO_ID, t.deps);
    expect(t.enviados.map((x) => x.texto)).toEqual(['Ese botón ya no es válido.']);
  });

  it('la clave de idempotencia no cambia con el sufijo', async () => {
    sembrarIntento();
    const t = montar();
    await confirmarPago(ctxDe(), INTENTO_ID, t.deps, sufijoActual());
    expect(t.ejecutar.mock.calls[0]?.[0].claveIdempotencia).toBe(claveDePago(INTENTO_ID));
  });
});
