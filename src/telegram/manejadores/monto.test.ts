import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClienteAdmin } from '@/datos/admin';
import type { Llave } from '@/datos/llaves';
import type { ContextoBot, Conversacion, DepsBot } from '../contexto';
import { updateSchema } from '../tipos';

vi.mock('server-only', () => ({}));

const m = vi.hoisted(() => ({ proponer: vi.fn(), fijar: vi.fn(), borrar: vi.fn() }));

vi.mock('@/pagos/proponer', async (original) => ({
  ...(await original<typeof import('@/pagos/proponer')>()),
  proponerDesdeCadena: m.proponer,
}));
vi.mock('../conversacion', () => ({ conversaciones: () => ({ fijar: m.fijar, borrar: m.borrar }) }));

const { manejarMonto } = await import('./monto');

const LLAVE: Llave = {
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
  categorias: ['mercado'],
  max_pagos_dia: 5,
  nota_estado: null,
  creado_en: '2026-11-28T00:00:00Z',
};

function ctx(texto: string | null, fallos = 0, contexto?: Conversacion['contexto']): ContextoBot {
  const conversacion: Conversacion = {
    estado: 'esperando_monto',
    contexto: contexto ?? { cadena: 'CADENA', textoPersona: 'pan', fallos },
    expiraEn: new Date('2026-11-28T16:00:00Z'),
  };
  return {
    update: updateSchema.parse({ update_id: 1 }),
    updateId: 1,
    chatId: 990000001,
    llave: LLAVE,
    mensaje: null,
    texto,
    callback: null,
    datosCallback: null,
    imagen: null,
    conversacion,
  };
}

function deps() {
  const enviados: string[] = [];
  const d: DepsBot = {
    telegram: {
      enviar: async (_c, t) => {
        enviados.push(t);
        return { messageId: 1 };
      },
      editar: async () => true,
      responderCallback: async () => true,
    },
    ahora: () => new Date('2026-11-28T15:00:00Z'),
    db: {} as ClienteAdmin,
  };
  return { d, enviados };
}

beforeEach(() => vi.clearAllMocks());

describe('manejarMonto', () => {
  it.each([
    ['35000', 35_000],
    ['35.000', 35_000],
    ['12500', 12_500],
    ['18 mil', 18_000],
    ['son 18.500 mijo', 18_500],
  ])('acepta %s', async (texto, esperado) => {
    const { d } = deps();
    await manejarMonto(ctx(texto), d);
    expect(m.borrar).toHaveBeenCalledWith(990000001);
    expect(m.proponer).toHaveBeenCalledWith(
      { chatId: 990000001, llave: LLAVE, cadena: 'CADENA', textoPersona: 'pan', montoCop: esperado },
      d,
    );
  });

  it.each([
    ['35,5', 'No estoy seguro del valor'],
    ['0', 'El valor mínimo es $1.000'],
    ['-5', 'No estoy seguro del valor'],
    ['1e5', 'No estoy seguro del valor'],
    ['doce mil', 'Escríbelo con números'],
    ['20 dólares', 'El valor va en pesos'],
    ['99999999999', 'demasiado alto'],
    ['no son 18 mil', 'Escríbelo solo con números, por ejemplo 18500 o 18 mil.'],
  ])('rechaza %j sin proponer: repite la pregunta', async (texto, fragmento) => {
    const { d, enviados } = deps();
    await manejarMonto(ctx(texto), d);
    expect(m.proponer).not.toHaveBeenCalled();
    expect(m.borrar).not.toHaveBeenCalled();
    expect(m.fijar).toHaveBeenCalledWith(990000001, 'esperando_monto', {
      cadena: 'CADENA',
      textoPersona: 'pan',
      fallos: 1,
    });
    expect(enviados[0]).toContain(fragmento);
  });

  it('un texto nulo (sin texto) cuenta como inválido', async () => {
    const { d, enviados } = deps();
    await manejarMonto(ctx(null), d);
    expect(m.proponer).not.toHaveBeenCalled();
    expect(enviados[0]).toContain('No estoy seguro del valor');
  });

  it('dos inválidos se permiten y la tercera respuesta inválida borra la conversación', async () => {
    const { d, enviados } = deps();
    await manejarMonto(ctx('doce mil', 1), d);
    expect(m.fijar).toHaveBeenCalledWith(990000001, 'esperando_monto', expect.objectContaining({ fallos: 2 }));
    expect(m.borrar).not.toHaveBeenCalled();

    vi.clearAllMocks();
    await manejarMonto(ctx('doce mil', 2), d);
    expect(m.proponer).not.toHaveBeenCalled();
    expect(m.borrar).toHaveBeenCalledWith(990000001);
    expect(m.fijar).not.toHaveBeenCalled();
    expect(enviados.at(-1)).toContain('Manda de nuevo la foto');
  });

  it('un inválido y luego "18 mil" propone 18.000', async () => {
    const { d } = deps();
    await manejarMonto(ctx('hola'), d);
    expect(m.fijar).toHaveBeenCalledTimes(1);
    await manejarMonto(ctx('18 mil', 1), d);
    expect(m.proponer).toHaveBeenCalledWith(expect.objectContaining({ montoCop: 18_000 }), d);
  });

  it('un contexto de conversación corrupto la borra', async () => {
    const { d } = deps();
    await manejarMonto(ctx('35000', 0, { otra: 1 }), d);
    expect(m.proponer).not.toHaveBeenCalled();
    expect(m.borrar).toHaveBeenCalled();
  });
});
