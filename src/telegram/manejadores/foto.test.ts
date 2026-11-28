import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClienteAdmin } from '@/datos/admin';
import type { Llave } from '@/datos/llaves';
import type { ContextoBot, DepsBot } from '../contexto';
import { updateSchema } from '../tipos';

vi.mock('server-only', () => ({}));

const m = vi.hoisted(() => ({ proponer: vi.fn(), descargar: vi.fn(), decodificar: vi.fn() }));

vi.mock('@/pagos/proponer', () => ({ proponerDesdeCadena: m.proponer }));
vi.mock('../cliente', () => ({ descargarArchivo: m.descargar }));
vi.mock('@/qr/decodificar-imagen', () => ({ decodificarQr: m.decodificar }));

const { manejarCodigo, manejarImagen } = await import('./foto');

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

function ctx(extra: Partial<ContextoBot>): ContextoBot {
  return {
    update: updateSchema.parse({ update_id: 1 }),
    updateId: 1,
    chatId: 990000001,
    llave: LLAVE,
    mensaje: null,
    texto: null,
    callback: null,
    datosCallback: null,
    imagen: null,
    conversacion: null,
    ...extra,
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

const FOTO = { fileId: 'F1', origen: 'foto' as const, bytes: 1000 };
const MENSAJE = { message_id: 5, chat: { id: 990000001 }, caption: 'pago el mercado' };

beforeEach(() => vi.clearAllMocks());

describe('manejarImagen', () => {
  it('descarga, decodifica y propone con el pie de foto como texto de la persona', async () => {
    m.descargar.mockResolvedValue(new Uint8Array([1, 2, 3]));
    m.decodificar.mockResolvedValue({ ok: true, cadena: '000201...', ms: 5 });
    const { d } = deps();
    await manejarImagen(ctx({ imagen: FOTO, mensaje: MENSAJE }), d);
    expect(m.descargar).toHaveBeenCalledWith('F1', 5_000_000);
    expect(m.proponer).toHaveBeenCalledWith(
      { chatId: 990000001, llave: LLAVE, cadena: '000201...', textoPersona: 'pago el mercado' },
      d,
    );
  });

  it('sin QR en la foto: mensaje y nada que proponer', async () => {
    m.descargar.mockResolvedValue(new Uint8Array([1]));
    m.decodificar.mockResolvedValue({ ok: false, error: 'SIN_QR' });
    const { d, enviados } = deps();
    await manejarImagen(ctx({ imagen: FOTO }), d);
    expect(m.proponer).not.toHaveBeenCalled();
    expect(enviados[0]).toBe('No encontré un QR en la foto. Tómala más cerca y con luz, o pega el código del QR.');
  });

  it('falla la descarga: mensaje claro, sin propuesta', async () => {
    m.descargar.mockRejectedValue(new Error('x'));
    const { d, enviados } = deps();
    await manejarImagen(ctx({ imagen: FOTO }), d);
    expect(m.proponer).not.toHaveBeenCalled();
    expect(enviados[0]).toContain('No pude descargar la foto');
  });

  it('foto declarada de más de 5 MB: ni se descarga', async () => {
    const { d, enviados } = deps();
    await manejarImagen(ctx({ imagen: { ...FOTO, bytes: 6_000_000 } }), d);
    expect(m.descargar).not.toHaveBeenCalled();
    expect(enviados[0]).toContain('muy pesada');
  });
});

describe('manejarCodigo', () => {
  it('pasa la cadena pegada, sin texto de la persona', async () => {
    const { d } = deps();
    await manejarCodigo(ctx({ texto: '000201...6304ABCD' }), d);
    expect(m.proponer).toHaveBeenCalledWith(
      { chatId: 990000001, llave: LLAVE, cadena: '000201...6304ABCD', textoPersona: null },
      d,
    );
  });
});
