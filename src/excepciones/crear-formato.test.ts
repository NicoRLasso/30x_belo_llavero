/**
 * Fix (prueba real, 28-nov): el texto de la solicitud decía el comercio en
 * MAYÚSCULAS ("…en DROGUERIA SAN RAFAEL, en Pereira…") porque el nombre llega
 * crudo del QR. Con el interruptor encendido, comercio y ciudad se pasan a la
 * redacción (IA y plantilla) con `nombreParaMostrar`; el intento no cambia.
 * Apagado, todo igual.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClienteAdmin } from '@/datos/admin';
import type { Llave } from '@/datos/llaves';
import type { ContextoSolicitud } from '@/dominio/solicitud-excepcion';

vi.mock('server-only', () => ({}));

const mocks = vi.hoisted(() => ({ insertar: vi.fn(), actualizar: vi.fn() }));

const INTENTO = {
  id: 'i1',
  dueno_id: 'd1',
  llave_id: 'l1',
  estado: 'bloqueado',
  monto_cop: 186000,
  categoria: 'salud',
  comercio_llave: 'c1',
  comercio_nombre: 'DROGUERIA SAN RAFAEL',
  comercio_ciudad: 'PEREIRA',
};

vi.mock('@/datos/intentos', () => ({
  intentoPorId: vi.fn(async () => ({ ...INTENTO })),
  actualizarIntento: mocks.actualizar,
  nombreDeDueno: vi.fn(async () => 'Camilo'),
}));
vi.mock('@/datos/solicitudes', () => ({
  solicitudPorIntento: vi.fn(async () => null),
  insertarSolicitud: mocks.insertar,
}));
vi.mock('@/datos/auditoria', () => ({ registrar: vi.fn() }));
vi.mock('@/datos/llaves', () => ({
  llavePorId: vi.fn(async () => null),
  reglasDe: vi.fn(() => ({ cupoCop: 800000, topePagoCop: 150000, periodo: 'mensual', categorias: ['salud'] })),
  estadoDeLlave: vi.fn(async () => ({ gastadoPeriodoCop: 18000 })),
  evaluarConRegistro: vi.fn(() => ({ tipo: 'requiere_excepcion', motivos: ['supera_tope'], avisos: [] })),
}));

const { crearSolicitud } = await import('./crear');
const { armarBorradorPlantilla } = await import('./borrador-plantilla');
const { mensajeBorrador } = await import('@/ia/borrador');
const { validarBorrador } = await import('@/ia/guardia');

const LLAVE = { id: 'l1', nombre: 'Gloria', estado: 'activa' } as unknown as Llave;
const DEPS = { db: {} as unknown as ClienteAdmin, ahora: () => new Date('2026-11-28T18:31:00Z') };

beforeEach(() => {
  mocks.insertar.mockReset();
  mocks.insertar.mockImplementation(async (_db: unknown, n: Record<string, unknown>) => ({ id: 's1', ...n }));
  mocks.actualizar.mockReset();
  mocks.actualizar.mockImplementation(async () => ({ ...INTENTO }));
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

async function crear(): Promise<{ ctx: ContextoSolicitud | null; resumen: string }> {
  let ctx: ContextoSolicitud | null = null;
  const r = await crearSolicitud(
    {
      intento: { id: 'i1' },
      llave: LLAVE,
      motivoPersona: null,
      redactar: async (c) => {
        ctx = c;
        return { borrador: armarBorradorPlantilla(c), origen: 'plantilla' }; // sin IA: plantilla
      },
    },
    DEPS,
  );
  expect(r.tipo).toBe('creada');
  const n = mocks.insertar.mock.calls[0]?.[1] as { borrador: { resumen: string } };
  return { ctx, resumen: n.borrador.resumen };
}

describe('formato del comercio en la redacción de la solicitud', () => {
  it('interruptor encendido: la IA recibe y la plantilla escribe "Drogueria San Rafael (Pereira…)"', async () => {
    vi.stubEnv('VERIFICACION_SIMULADA', '1');
    const { ctx, resumen } = await crear();
    expect(ctx).toMatchObject({ comercio: 'Drogueria San Rafael', ciudad: 'Pereira' });
    if (!ctx) throw new Error('sin contexto');
    const aLaIa = mensajeBorrador(ctx);
    expect(aLaIa).toContain('Drogueria San Rafael');
    expect(aLaIa).not.toContain('DROGUERIA');
    expect(resumen).toContain('en Drogueria San Rafael (Pereira, Salud).');
    expect(resumen).not.toMatch(/DROGUERIA|PEREIRA/);
    // El dato del intento no cambia (nada lo actualiza salvo el estado).
    expect(mocks.actualizar.mock.calls.every((c) => Object.keys(c[2] as object).join() === 'estado')).toBe(true);
  });

  it('la guardia acepta un texto de la IA con el nombre formateado (no compara el nombre)', async () => {
    vi.stubEnv('VERIFICACION_SIMULADA', '1');
    const { ctx } = await crear();
    if (!ctx) throw new Error('sin contexto');
    const borrador = {
      resumen: 'Gloria quiere pagar $186.000 en Drogueria San Rafael, en Pereira. Supera su tope por pago de $150.000 en $36.000.',
      opciones: { unaVez: 'Se paga solo este pago.', subirLimite: null, rechazar: 'No se paga y Gloria recibe el aviso.' },
    };
    expect(validarBorrador(borrador, ctx)).toEqual({ ok: true });
    expect(validarBorrador({ ...borrador, resumen: borrador.resumen.replace('Drogueria San Rafael', 'DROGUERIA SAN RAFAEL') }, ctx)).toEqual({ ok: true });
  });

  it('interruptor apagado: igual que siempre (el nombre crudo del QR)', async () => {
    vi.stubEnv('VERIFICACION_SIMULADA', '');
    const { ctx, resumen } = await crear();
    expect(ctx).toMatchObject({ comercio: 'DROGUERIA SAN RAFAEL', ciudad: 'PEREIRA' });
    expect(resumen).toContain('en DROGUERIA SAN RAFAEL (PEREIRA, Salud).');
  });
});
