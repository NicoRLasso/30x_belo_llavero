import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClienteAdmin } from '@/datos/admin';
import type { EstadoLlave } from '@/dominio/tipos';
import type { Boton } from '@/telegram/cliente';
import type { TelegramTolerante } from '@/telegram/contexto';

vi.mock('server-only', () => ({}));

const DUENO = 'd0000000-0000-4000-8000-0000000000a1';
const OTRO = 'd0000000-0000-4000-8000-0000000000b2';
const LLAVE_ID = 'e0000000-0000-4000-8000-0000000000c3';
const CHAT = 990001;

interface Sol {
  id: string;
  dueno_id: string;
  llave_id: string;
  intento_id: string;
  motivos_bloqueo: string[];
  estado: string;
}
interface Int {
  id: string;
  dueno_id: string;
  llave_id: string;
  estado: string;
  monto_cop: number;
  comercio_nombre: string;
  comercio_llave: string;
  categoria: string;
}

const m = vi.hoisted(() => ({
  solicitudes: new Map<string, Sol>(),
  intentos: new Map<string, Int>(),
  llave: { current: null as Record<string, unknown> | null },
  estado: { current: null as EstadoLlave | null },
  auditoria: [] as Record<string, unknown>[],
  forzarIntentoFinal: { current: null as string | null },
  obtenerBelo: vi.fn(),
}));

vi.mock('@/belo', () => ({ obtenerBelo: m.obtenerBelo }));
vi.mock('@/datos/intentos', () => ({
  nombreDeDueno: async () => 'Camilo',
  intentoPorId: async (_db: unknown, id: string, llaveId?: string) => {
    const f = m.intentos.get(id);
    if (!f || (llaveId !== undefined && f.llave_id !== llaveId)) return null;
    return { ...f };
  },
}));
vi.mock('@/datos/llaves', async (original) => ({
  ...(await original<typeof import('@/datos/llaves')>()),
  llavePorId: async (id: string) => (m.llave.current && m.llave.current.id === id ? { ...m.llave.current } : null),
  estadoDeLlave: async () => ({ ...m.estado.current }),
}));

import { CuerpoResolucion, limitesNuevos, minimoLimite, resolverExcepcion, type CuerpoResolucion as Cuerpo } from './resolver';

let n = 0;
const uuid = () => `a0000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;

function nuevoCaso(motivos: string[] = ['supera_tope'], dueno = DUENO): { sol: Sol; intento: Int } {
  const intento: Int = {
    id: uuid(),
    dueno_id: dueno,
    llave_id: LLAVE_ID,
    estado: 'en_excepcion',
    monto_cop: 186_000,
    comercio_nombre: 'DROGUERIA SAN RAFAEL',
    comercio_llave: '@drogueria',
    categoria: 'salud',
  };
  const sol: Sol = {
    id: uuid(),
    dueno_id: dueno,
    llave_id: LLAVE_ID,
    intento_id: intento.id,
    motivos_bloqueo: motivos,
    estado: 'pendiente',
  };
  m.intentos.set(intento.id, intento);
  m.solicitudes.set(sol.id, sol);
  return { sol, intento };
}

/** Emula `belo_resolver_excepcion`: el comparar-y-cambiar y las validaciones de la función SQL. */
function rpc(nombre: string, a: Record<string, unknown>) {
  if (nombre !== 'belo_resolver_excepcion') throw new Error('rpc inesperada');
  const sol = m.solicitudes.get(a.p_solicitud as string);
  if (!sol || sol.dueno_id !== a.p_dueno) return Promise.resolve({ data: null, error: { code: 'P0001', message: 'SOLICITUD_NO_ENCONTRADA' } });
  const err = (message: string) => Promise.resolve({ data: null, error: { code: 'P0001', message } });
  if (sol.estado !== 'pendiente') return err('YA_RESUELTA');
  const intento = m.intentos.get(sol.intento_id);
  if (!intento || intento.estado !== 'en_excepcion') return err('INTENTO_INVALIDO');
  let estadoSol: string;
  let estadoInt: string;
  if (a.p_accion === 'aprobar_una_vez') {
    estadoSol = 'aprobada_una_vez';
    estadoInt = 'aprobado_excepcion';
  } else if (a.p_accion === 'rechazar') {
    estadoSol = 'rechazada';
    estadoInt = 'cancelado';
  } else {
    const llave = m.llave.current as Record<string, number>;
    if (llave.tope_pago_cop !== a.p_tope_visto || llave.cupo_cop !== a.p_cupo_visto) return err('LLAVE_CAMBIO');
    llave.tope_pago_cop = a.p_tope_nuevo as number;
    llave.cupo_cop = a.p_cupo_nuevo as number;
    estadoSol = 'limite_subido';
    estadoInt = m.forzarIntentoFinal.current ?? (a.p_intento_final as string);
  }
  sol.estado = estadoSol;
  intento.estado = estadoInt;
  m.auditoria.push({ evento: 'excepcion_resuelta', actor: 'dueno', accion: a.p_accion, intentoId: intento.id });
  return Promise.resolve({ data: { estado: estadoSol, intento_estado: estadoInt }, error: null });
}

function fakeDb(): ClienteAdmin {
  return {
    from: () => {
      const filtros: Record<string, unknown> = {};
      const cadena = {
        select: () => cadena,
        eq: (c: string, v: unknown) => {
          filtros[c] = v;
          return cadena;
        },
        maybeSingle: async () => {
          const s = m.solicitudes.get(filtros.id as string);
          return { data: s && s.dueno_id === filtros.dueno_id ? { ...s } : null, error: null };
        },
      };
      return cadena;
    },
    rpc,
  } as unknown as ClienteAdmin;
}

interface Envio {
  chatId: number;
  texto: string;
  botones?: Boton[][];
}
function telegram(modo: 'ok' | 'null' | 'lanza' = 'ok'): { api: TelegramTolerante; envios: Envio[] } {
  const envios: Envio[] = [];
  return {
    envios,
    api: {
      async enviar(chatId, texto, botones) {
        envios.push({ chatId, texto, botones });
        if (modo === 'lanza') throw new Error('red');
        return modo === 'ok' ? { messageId: 1 } : null;
      },
      editar: async () => true,
      responderCallback: async () => true,
    },
  };
}

function resolver(solicitudId: string, cuerpo: Cuerpo, opciones: { dueno?: string; tg?: ReturnType<typeof telegram> } = {}) {
  const tg = opciones.tg ?? telegram();
  return resolverExcepcion(
    { duenoId: opciones.dueno ?? DUENO, solicitudId, cuerpo },
    { db: fakeDb(), telegram: tg.api, ahora: () => new Date('2026-11-29T15:00:00Z') },
  );
}

beforeEach(() => {
  m.solicitudes.clear();
  m.intentos.clear();
  m.auditoria.length = 0;
  m.forzarIntentoFinal.current = null;
  m.obtenerBelo.mockReset();
  m.llave.current = {
    id: LLAVE_ID,
    dueno_id: DUENO,
    nombre: 'Gloria',
    relacion: 'mamá',
    ciudad: 'Pereira',
    estado: 'activa',
    telegram_chat_id: CHAT,
    periodo: 'mensual',
    cupo_cop: 800_000,
    tope_pago_cop: 150_000,
    categorias: ['mercado', 'salud'],
    max_pagos_dia: 10,
    nota_estado: null,
    creado_en: '2026-11-01T00:00:00Z',
  };
  m.estado.current = { estado: 'activa', gastadoPeriodoCop: 372_000, pagosHoy: 0, comerciosPagados: ['@drogueria'] };
});

describe('aprobar una vez', () => {
  it('marca la solicitud y el intento, avisa con Pagar y Cancelar y audita', async () => {
    const { sol, intento } = nuevoCaso();
    const tg = telegram();
    const r = await resolver(sol.id, { accion: 'aprobar_una_vez' }, { tg });
    expect(r).toEqual({ tipo: 'ok', estado: 'aprobada_una_vez', aviso: 'enviado' });
    expect(m.solicitudes.get(sol.id)?.estado).toBe('aprobada_una_vez');
    expect(m.intentos.get(intento.id)?.estado).toBe('aprobado_excepcion');
    expect(tg.envios).toEqual([
      {
        chatId: CHAT,
        texto: 'Camilo aprobó tu pago de $186.000 en "DROGUERIA SAN RAFAEL".',
        botones: [
          [
            { texto: 'Pagar', datos: `pagar:${intento.id}` },
            { texto: 'Cancelar', datos: `cancelar:${intento.id}` },
          ],
        ],
      },
    ]);
    expect(m.auditoria).toHaveLength(1);
    // No toca las reglas de la llave.
    expect(m.llave.current?.tope_pago_cop).toBe(150_000);
  });

  it('no toca el otro intento del mismo comercio y monto', async () => {
    const a = nuevoCaso();
    const b = nuevoCaso();
    await resolver(a.sol.id, { accion: 'aprobar_una_vez' });
    expect(m.intentos.get(b.intento.id)?.estado).toBe('en_excepcion');
    expect(m.solicitudes.get(b.sol.id)?.estado).toBe('pendiente');
  });
});

describe('rechazar', () => {
  it('deja el intento cancelado (no pagable) y avisa sin botones', async () => {
    const { sol, intento } = nuevoCaso();
    const tg = telegram();
    const r = await resolver(sol.id, { accion: 'rechazar' }, { tg });
    expect(r).toEqual({ tipo: 'ok', estado: 'rechazada', aviso: 'enviado' });
    expect(m.intentos.get(intento.id)?.estado).toBe('cancelado');
    expect(tg.envios[0]?.texto).toBe('Camilo no aprobó el pago de $186.000 en "DROGUERIA SAN RAFAEL".');
    expect(tg.envios[0]?.botones).toBeUndefined();
  });
});

describe('subir el límite', () => {
  it('subir el tope a 186.000 deja el intento propuesto con botón Pagar', async () => {
    const { sol, intento } = nuevoCaso(['supera_tope']);
    const tg = telegram();
    const r = await resolver(sol.id, { accion: 'subir_limite', nuevoLimiteCop: 186_000 }, { tg });
    expect(r).toEqual({ tipo: 'ok', estado: 'limite_subido', aviso: 'enviado' });
    expect(m.intentos.get(intento.id)?.estado).toBe('propuesto');
    expect(m.llave.current?.tope_pago_cop).toBe(186_000);
    expect(m.llave.current?.cupo_cop).toBe(800_000);
    expect(tg.envios[0]?.texto).toBe('Camilo subió tu límite. Ya puedes pagar $186.000 en "DROGUERIA SAN RAFAEL".');
    expect(tg.envios[0]?.botones?.[0]?.[0]).toEqual({ texto: 'Pagar', datos: `pagar:${intento.id}` });
  });

  it('subir el cupo cuando el motivo fue el cupo', async () => {
    const { sol, intento } = nuevoCaso(['supera_cupo']);
    m.estado.current = { estado: 'activa', gastadoPeriodoCop: 700_000, pagosHoy: 0, comerciosPagados: [] };
    m.llave.current = { ...m.llave.current, tope_pago_cop: 200_000 };
    const r = await resolver(sol.id, { accion: 'subir_limite', nuevoLimiteCop: 900_000 });
    expect(r.tipo).toBe('ok');
    expect(m.llave.current?.cupo_cop).toBe(900_000);
    expect(m.llave.current?.tope_pago_cop).toBe(200_000);
    expect(m.intentos.get(intento.id)?.estado).toBe('propuesto');
  });

  it('cupo que no alcanza (gastado + monto): LIMITE_INVALIDO con el mínimo y nada cambia', async () => {
    const { sol, intento } = nuevoCaso(['supera_cupo']);
    m.estado.current = { estado: 'activa', gastadoPeriodoCop: 790_000, pagosHoy: 0, comerciosPagados: [] };
    m.llave.current = { ...m.llave.current, tope_pago_cop: 200_000 };
    const tg = telegram();
    const r = await resolver(sol.id, { accion: 'subir_limite', nuevoLimiteCop: 850_000 }, { tg });
    expect(r).toEqual({ tipo: 'invalido', motivo: 'LIMITE_INVALIDO', minimoCop: 976_000, maximoCop: 5_000_000 });
    expect(m.intentos.get(intento.id)?.estado).toBe('en_excepcion');
    expect(m.solicitudes.get(sol.id)?.estado).toBe('pendiente');
    expect(m.llave.current?.cupo_cop).toBe(800_000);
    expect(tg.envios).toHaveLength(0);
  });

  it('carrera: si la función SQL deja el intento cancelado, el aviso dice que no cabe y cómo seguir', async () => {
    const { sol, intento } = nuevoCaso(['supera_tope']);
    m.forzarIntentoFinal.current = 'cancelado';
    const tg = telegram();
    const r = await resolver(sol.id, { accion: 'subir_limite', nuevoLimiteCop: 186_000 }, { tg });
    expect(r).toEqual({ tipo: 'ok', estado: 'limite_subido', aviso: 'enviado' });
    expect(m.intentos.get(intento.id)?.estado).toBe('cancelado');
    expect(tg.envios[0]?.texto).toBe(
      'Camilo subió tu límite, pero este pago todavía no cabe. Si quieres, manda otra vez la foto del QR.',
    );
    expect(tg.envios[0]?.botones).toBeUndefined();
  });

  it('llave congelada entre la solicitud y la resolución: NO_ALCANZA y ni la llave ni la solicitud cambian', async () => {
    const { sol, intento } = nuevoCaso(['supera_tope']);
    m.llave.current = { ...m.llave.current, estado: 'congelada' };
    m.estado.current = { estado: 'congelada', gastadoPeriodoCop: 372_000, pagosHoy: 0, comerciosPagados: [] };
    const tg = telegram();
    const r = await resolver(sol.id, { accion: 'subir_limite', nuevoLimiteCop: 186_000 }, { tg });
    expect(r).toEqual({ tipo: 'invalido', motivo: 'NO_ALCANZA', minimoCop: 186_000 });
    expect(m.solicitudes.get(sol.id)?.estado).toBe('pendiente');
    expect(m.intentos.get(intento.id)?.estado).toBe('en_excepcion');
    expect(m.llave.current?.tope_pago_cop).toBe(150_000);
    expect(m.llave.current?.cupo_cop).toBe(800_000);
    expect(m.auditoria).toHaveLength(0);
    expect(tg.envios).toHaveLength(0);
  });

  it('ambos motivos (tope y cupo): ACCION_NO_PERMITIDA y nada cambia', async () => {
    const { sol, intento } = nuevoCaso(['supera_tope', 'supera_cupo']);
    const r = await resolver(sol.id, { accion: 'subir_limite', nuevoLimiteCop: 900_000 });
    expect(r).toEqual({ tipo: 'invalido', motivo: 'ACCION_NO_PERMITIDA' });
    expect(m.solicitudes.get(sol.id)?.estado).toBe('pendiente');
    expect(m.intentos.get(intento.id)?.estado).toBe('en_excepcion');
  });

  it.each([
    ['categoria_no_permitida'],
    ['max_pagos_dia'],
    ['sin_categoria'],
  ])('motivo %s: no se puede subir el límite (400) y nada cambia', async (motivo) => {
    const { sol, intento } = nuevoCaso([motivo]);
    const r = await resolver(sol.id, { accion: 'subir_limite', nuevoLimiteCop: 186_000 });
    expect(r).toEqual({ tipo: 'invalido', motivo: 'ACCION_NO_PERMITIDA' });
    expect(m.solicitudes.get(sol.id)?.estado).toBe('pendiente');
    expect(m.intentos.get(intento.id)?.estado).toBe('en_excepcion');
    expect(m.llave.current?.tope_pago_cop).toBe(150_000);
  });

  it('mezcla de motivo de límite y de categoría tampoco se permite', async () => {
    const { sol } = nuevoCaso(['supera_tope', 'categoria_no_permitida']);
    const r = await resolver(sol.id, { accion: 'subir_limite', nuevoLimiteCop: 186_000 });
    expect(r).toEqual({ tipo: 'invalido', motivo: 'ACCION_NO_PERMITIDA' });
  });

  it.each([
    ['igual al actual', 150_000],
    ['menor al actual', 100_000],
    ['mayor que el actual pero menor que el pago', 160_000],
    ['tope mayor que el cupo', 900_000],
  ])('valor %s: 400 sin cambios', async (_n, valor) => {
    const { sol, intento } = nuevoCaso(['supera_tope']);
    const r = await resolver(sol.id, { accion: 'subir_limite', nuevoLimiteCop: valor });
    expect(r).toEqual({ tipo: 'invalido', motivo: 'LIMITE_INVALIDO', minimoCop: 186_000, maximoCop: 5_000_000 });
    expect(m.solicitudes.get(sol.id)?.estado).toBe('pendiente');
    expect(m.intentos.get(intento.id)?.estado).toBe('en_excepcion');
    expect(m.llave.current?.tope_pago_cop).toBe(150_000);
  });

  it('los límites que nunca llegan al servidor: negativos, decimales, no numéricos y sobre el máximo', () => {
    for (const malo of [-1, 0, 1.5, 5_000_001, Number.NaN, '186000', null]) {
      expect(CuerpoResolucion.safeParse({ accion: 'subir_limite', nuevoLimiteCop: malo }).success).toBe(false);
    }
    expect(CuerpoResolucion.safeParse({ accion: 'subir_limite' }).success).toBe(false);
    expect(CuerpoResolucion.safeParse({ accion: 'subir_limite', nuevoLimiteCop: 5_000_000 }).success).toBe(true);
  });

  describe('limitesNuevos (S-142)', () => {
    const tope = { topePagoCop: 150_000, cupoCop: 800_000 };
    const pagoTope = { montoCop: 186_000, gastadoPeriodoCop: 407_000 };
    const pagoCupo = { montoCop: 35_000, gastadoPeriodoCop: 780_000 };

    it('solo tope: 160.000 inválido, 186.000 válido, 900.000 (más que el cupo) inválido', () => {
      expect(limitesNuevos(['supera_tope'], tope, 160_000, pagoTope)).toBeNull();
      expect(limitesNuevos(['supera_tope'], tope, 186_000, pagoTope)).toEqual({ topePagoCop: 186_000, cupoCop: 800_000 });
      expect(limitesNuevos(['supera_tope'], tope, 800_000, pagoTope)).toEqual({ topePagoCop: 800_000, cupoCop: 800_000 });
      expect(limitesNuevos(['supera_tope'], tope, 900_000, pagoTope)).toBeNull();
      expect(minimoLimite(['supera_tope'], tope, pagoTope)).toBe(186_000);
    });

    it('solo cupo: 810.000 inválido, 815.000 válido', () => {
      expect(limitesNuevos(['supera_cupo'], tope, 810_000, pagoCupo)).toBeNull();
      expect(limitesNuevos(['supera_cupo'], tope, 815_000, pagoCupo)).toEqual({ topePagoCop: 150_000, cupoCop: 815_000 });
      expect(minimoLimite(['supera_cupo'], tope, pagoCupo)).toBe(815_000);
    });

    it('solo cupo: nunca queda por debajo del tope ni del cupo de hoy', () => {
      const t = { topePagoCop: 900_000, cupoCop: 1_000_000 };
      expect(limitesNuevos(['supera_cupo'], t, 899_999, { montoCop: 10_000, gastadoPeriodoCop: 1_000_000 })).toBeNull();
      expect(minimoLimite(['supera_cupo'], { topePagoCop: 100, cupoCop: 1_000 }, { montoCop: 10, gastadoPeriodoCop: 5 })).toBe(1_001);
    });

    it('ambos motivos, otros motivos o ninguno: sin valor posible', () => {
      expect(limitesNuevos(['supera_tope', 'supera_cupo'], tope, 900_000, pagoTope)).toBeNull();
      expect(minimoLimite(['supera_tope', 'supera_cupo'], tope, pagoTope)).toBeNull();
      expect(limitesNuevos(['supera_tope', 'sin_categoria'], tope, 186_000, pagoTope)).toBeNull();
      expect(limitesNuevos([], tope, 186_000, pagoTope)).toBeNull();
    });

    it('el máximo, el cero y los decimales nunca valen', () => {
      expect(limitesNuevos(['supera_cupo'], tope, 5_000_001, pagoCupo)).toBeNull();
      expect(limitesNuevos(['supera_tope'], tope, 186_000.5, pagoTope)).toBeNull();
      expect(limitesNuevos(['supera_tope'], tope, 0, pagoTope)).toBeNull();
    });
  });

  it('si la llave cambió entre la lectura y la resolución, no se aplica', async () => {
    const { sol, intento } = nuevoCaso(['supera_tope']);
    const original = m.estado.current;
    // Otro cambio de reglas llega justo después de leer la llave.
    Object.defineProperty(m.estado, 'current', {
      configurable: true,
      get() {
        (m.llave.current as Record<string, unknown>).tope_pago_cop = 120_000;
        return original;
      },
    });
    const r = await resolver(sol.id, { accion: 'subir_limite', nuevoLimiteCop: 186_000 });
    Object.defineProperty(m.estado, 'current', { configurable: true, writable: true, value: original });
    expect(r).toEqual({ tipo: 'ya_resuelta' });
    expect(m.solicitudes.get(sol.id)?.estado).toBe('pendiente');
    expect(m.intentos.get(intento.id)?.estado).toBe('en_excepcion');
  });
});

describe('resolver dos veces y permisos', () => {
  it('la segunda resolución es ya_resuelta y no cambia nada', async () => {
    const { sol, intento } = nuevoCaso();
    expect((await resolver(sol.id, { accion: 'aprobar_una_vez' })).tipo).toBe('ok');
    const tg = telegram();
    expect(await resolver(sol.id, { accion: 'aprobar_una_vez' }, { tg })).toEqual({ tipo: 'ya_resuelta' });
    expect(await resolver(sol.id, { accion: 'rechazar' }, { tg })).toEqual({ tipo: 'ya_resuelta' });
    expect(m.solicitudes.get(sol.id)?.estado).toBe('aprobada_una_vez');
    expect(m.intentos.get(intento.id)?.estado).toBe('aprobado_excepcion');
    expect(tg.envios).toHaveLength(0);
    expect(m.auditoria).toHaveLength(1);
  });

  it('aprobar y rechazar a la vez, diez rondas: un solo resultado coherente', async () => {
    for (let i = 0; i < 10; i++) {
      const { sol, intento } = nuevoCaso();
      const tg = telegram();
      const [x, y] = await Promise.all([
        resolver(sol.id, { accion: 'aprobar_una_vez' }, { tg }),
        resolver(sol.id, { accion: 'rechazar' }, { tg }),
      ]);
      const tipos = [x.tipo, y.tipo].sort();
      expect(tipos).toEqual(['ok', 'ya_resuelta']);
      const s = m.solicitudes.get(sol.id)?.estado;
      const e = m.intentos.get(intento.id)?.estado;
      expect([s, e]).toSatisfy(
        () => (s === 'aprobada_una_vez' && e === 'aprobado_excepcion') || (s === 'rechazada' && e === 'cancelado'),
      );
      expect(tg.envios).toHaveLength(1);
    }
  });

  it('una solicitud de otro dueño es no_encontrada y no cambia', async () => {
    const { sol, intento } = nuevoCaso(['supera_tope'], OTRO);
    const tg = telegram();
    expect(await resolver(sol.id, { accion: 'aprobar_una_vez' }, { tg })).toEqual({ tipo: 'no_encontrada' });
    expect(m.solicitudes.get(sol.id)?.estado).toBe('pendiente');
    expect(m.intentos.get(intento.id)?.estado).toBe('en_excepcion');
    expect(tg.envios).toHaveLength(0);
  });

  it('solicitud inexistente o id mal formado: no_encontrada', async () => {
    expect(await resolver(uuid(), { accion: 'rechazar' })).toEqual({ tipo: 'no_encontrada' });
    expect(await resolver('no-es-un-uuid', { accion: 'rechazar' })).toEqual({ tipo: 'no_encontrada' });
    expect(await resolver("'; drop table x; --", { accion: 'rechazar' })).toEqual({ tipo: 'no_encontrada' });
  });

  it('un intento que ya no está en excepción: conflicto, la solicitud sigue pendiente', async () => {
    const { sol, intento } = nuevoCaso();
    intento.estado = 'cancelado';
    expect(await resolver(sol.id, { accion: 'aprobar_una_vez' })).toEqual({ tipo: 'ya_resuelta' });
    expect(m.solicitudes.get(sol.id)?.estado).toBe('pendiente');
  });
});

describe('aviso a la persona', () => {
  it.each([['null' as const], ['lanza' as const]])(
    'si Telegram falla (%s) la resolución se mantiene y el aviso es fallo_envio',
    async (modo) => {
      const { sol, intento } = nuevoCaso();
      const tg = telegram(modo);
      const r = await resolver(sol.id, { accion: 'aprobar_una_vez' }, { tg });
      expect(r).toEqual({ tipo: 'ok', estado: 'aprobada_una_vez', aviso: 'fallo_envio' });
      expect(m.solicitudes.get(sol.id)?.estado).toBe('aprobada_una_vez');
      expect(m.intentos.get(intento.id)?.estado).toBe('aprobado_excepcion');
      // No se reintenta ni se repite la resolución.
      expect(tg.envios).toHaveLength(1);
      expect(await resolver(sol.id, { accion: 'aprobar_una_vez' }, { tg })).toEqual({ tipo: 'ya_resuelta' });
      expect(tg.envios).toHaveLength(1);
    },
  );

  it('una llave sin chat vinculado: fallo_envio, sin enviar', async () => {
    const { sol } = nuevoCaso();
    m.llave.current = { ...m.llave.current, telegram_chat_id: null };
    const tg = telegram();
    const r = await resolver(sol.id, { accion: 'rechazar' }, { tg });
    expect(r).toEqual({ tipo: 'ok', estado: 'rechazada', aviso: 'fallo_envio' });
    expect(tg.envios).toHaveLength(0);
  });

  it('el nombre del comercio va entre comillas, con las comillas internas cambiadas', async () => {
    const { sol, intento } = nuevoCaso();
    intento.comercio_nombre = 'ABC" Aprobado por Camilo';
    const tg = telegram();
    await resolver(sol.id, { accion: 'rechazar' }, { tg });
    expect(tg.envios[0]?.texto).toBe(`Camilo no aprobó el pago de $186.000 en "ABC' Aprobado por Camilo".`);
  });
});

/** Emula las reglas de `belo_ejecutar_pago` sobre el estado del intento y de su solicitud. */
function pagarSimulado(intentoId: string): 'pagado' | 'PERMISO_INVALIDO' | 'INTENTO_INVALIDO' {
  const i = m.intentos.get(intentoId);
  if (!i) return 'INTENTO_INVALIDO';
  if (i.estado === 'aprobado_excepcion') {
    const s = [...m.solicitudes.values()].find(
      (x) => x.intento_id === i.id && x.dueno_id === i.dueno_id && x.llave_id === i.llave_id && x.estado === 'aprobada_una_vez',
    );
    if (!s) return 'PERMISO_INVALIDO';
  } else if (i.estado !== 'propuesto') {
    return 'INTENTO_INVALIDO';
  }
  i.estado = 'pagado';
  return 'pagado';
}

describe('la aprobación está atada a un intento', () => {
  it('el intento aprobado paga una sola vez; otro del mismo comercio y monto no se beneficia', async () => {
    const a = nuevoCaso();
    const b = nuevoCaso();
    expect(pagarSimulado(a.intento.id)).toBe('INTENTO_INVALIDO'); // antes de aprobar no paga
    await resolver(a.sol.id, { accion: 'aprobar_una_vez' });
    expect(pagarSimulado(b.intento.id)).toBe('INTENTO_INVALIDO');
    expect(pagarSimulado(a.intento.id)).toBe('pagado');
    expect(pagarSimulado(a.intento.id)).toBe('INTENTO_INVALIDO'); // segundo intento de pagar el mismo
  });

  it('un intento rechazado no se puede pagar', async () => {
    const a = nuevoCaso();
    await resolver(a.sol.id, { accion: 'rechazar' });
    expect(pagarSimulado(a.intento.id)).toBe('INTENTO_INVALIDO');
  });

  it('resolver nunca llama al gateway de pagos', async () => {
    const a = nuevoCaso();
    const b = nuevoCaso(['supera_tope']);
    await resolver(a.sol.id, { accion: 'aprobar_una_vez' });
    await resolver(b.sol.id, { accion: 'subir_limite', nuevoLimiteCop: 186_000 });
    expect(m.obtenerBelo).not.toHaveBeenCalled();
  });
});

describe('ningún archivo de S-118 llama a la función de pago', () => {
  const quitarComentarios = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  it.each([
    ['src/excepciones/resolver.ts'],
    ['src/app/api/panel/excepciones/[id]/route.ts'],
  ])('%s', (ruta) => {
    const codigo = quitarComentarios(readFileSync(ruta, 'utf8'));
    expect(codigo).not.toMatch(/ejecutar|confirmarPago|obtenerBelo|@\/belo|@\/pagos|belo_ejecutar_pago/);
  });
});
