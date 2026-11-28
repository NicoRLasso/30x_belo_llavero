import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Llave } from '@/datos/llaves';
import type { ContextoBot, DepsBot } from '../contexto';

vi.mock('server-only', () => ({}));

type Evento = { llave_id: string; evento: string; creado_en: string };

const m = vi.hoisted(() => ({
  store: [] as { llave_id: string; evento: string; creado_en: string }[],
  ahora: new Date('2026-11-28T15:00:00Z'),
  responderCupo: vi.fn(),
  responderPagos: vi.fn(),
  responderAyuda: vi.fn(),
  enviarMenu: vi.fn(),
  registrar: vi.fn(),
}));

vi.mock('../menu', () => ({
  BOTONES_MENU: [],
  responderCupo: m.responderCupo,
  responderPagos: m.responderPagos,
  responderAyuda: m.responderAyuda,
  enviarMenu: m.enviarMenu,
}));
vi.mock('@/datos/auditoria', () => ({ registrar: m.registrar }));
vi.mock('@/datos/intentos', () => ({ nombreDeDueno: async () => 'Camilo' }));

const { manejarTexto } = await import('./texto');
const { TEXTO_NO_ENTENDI } = await import('../plantillas/menu');

const LLAVE_ID = '11111111-1111-4111-8111-111111111111';
const llave = { id: LLAVE_ID, dueno_id: '22222222-2222-4222-8222-222222222222', nombre: 'Gloria' } as Llave;

function ctx(texto: string): ContextoBot {
  return { chatId: 990000001, llave, texto, callback: null } as unknown as ContextoBot;
}

function agregar(evento: string, hace_ms = 0): void {
  m.store.push({ llave_id: LLAVE_ID, evento, creado_en: new Date(m.ahora.getTime() - hace_ms).toISOString() });
}

function armar(opc: { fallar?: boolean } = {}): DepsBot {
  const db = {
    from(tabla: string) {
      let filas: Evento[] = tabla === 'auditoria' ? [...m.store] : [];
      const b: Record<string, unknown> = {
        select: () => b,
        eq: (c: string, v: string) => ((filas = filas.filter((f) => (f as Record<string, string>)[c] === v)), b),
        gte: (c: string, v: string) => ((filas = filas.filter((f) => (f as Record<string, string>)[c]! >= v)), b),
        order: () => ((filas = [...filas].reverse()), b), // el último insertado primero
        limit: (n: number) => ((filas = filas.slice(0, n)), b),
        then: (ok: (r: unknown) => unknown) =>
          Promise.resolve(opc.fallar ? { data: null, error: { code: 'XX000' } } : { data: filas, error: null }).then(ok),
      };
      return b;
    },
  };
  return {
    telegram: { enviar: vi.fn(), editar: vi.fn(), responderCallback: vi.fn() },
    ahora: () => m.ahora,
    db,
  } as unknown as DepsBot;
}

beforeEach(() => {
  vi.clearAllMocks();
  m.store.length = 0;
  m.registrar.mockImplementation(async (e: { evento: string }) => {
    agregar(e.evento);
    return true;
  });
  m.responderCupo.mockImplementation(async () => agregar('menu_cupo'));
  m.responderAyuda.mockImplementation(async () => agregar('menu_ayuda'));
});

// Sin IA configurada, un texto desconocido va directo a "No te entendí".
const DESCONOCIDO = 'mijo qué hay pa la semana';

describe('ayuda automática tras dos mensajes no entendidos (S-134)', () => {
  it('el primero recibe "No te entendí" y registra texto_no_entendido sin el texto; el segundo, la ayuda completa', async () => {
    const deps = armar();
    await manejarTexto(ctx(DESCONOCIDO), deps);
    expect(m.enviarMenu).toHaveBeenCalledWith(expect.anything(), deps, TEXTO_NO_ENTENDI);
    expect(m.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ evento: 'texto_no_entendido', actor: 'sistema', datos: {} }),
      expect.anything(),
    );
    expect(JSON.stringify(m.registrar.mock.calls)).not.toContain('semana');

    vi.clearAllMocks();
    await manejarTexto(ctx(DESCONOCIDO), deps);
    expect(m.responderAyuda).toHaveBeenCalledOnce();
    expect(m.enviarMenu).not.toHaveBeenCalled();
  });

  it('uno no entendido, "cuánto me queda", otro no entendido: el tercero recibe "No te entendí bien"', async () => {
    const deps = armar();
    await manejarTexto(ctx(DESCONOCIDO), deps);
    await manejarTexto(ctx('cuánto me queda'), deps);
    expect(m.responderCupo).toHaveBeenCalledOnce();
    vi.clearAllMocks();
    await manejarTexto(ctx(DESCONOCIDO), deps);
    expect(m.responderAyuda).not.toHaveBeenCalled();
    expect(m.enviarMenu).toHaveBeenCalledWith(expect.anything(), deps, TEXTO_NO_ENTENDI);
  });

  it('tras la ayuda automática, el siguiente no entendido vuelve a "No te entendí"', async () => {
    const deps = armar();
    await manejarTexto(ctx(DESCONOCIDO), deps);
    await manejarTexto(ctx(DESCONOCIDO), deps); // ayuda
    vi.clearAllMocks();
    await manejarTexto(ctx(DESCONOCIDO), deps);
    expect(m.responderAyuda).not.toHaveBeenCalled();
    expect(m.enviarMenu).toHaveBeenCalledWith(expect.anything(), deps, TEXTO_NO_ENTENDI);
  });

  it('un no entendido de hace más de 10 minutos no cuenta', async () => {
    agregar('texto_no_entendido', 11 * 60_000);
    const deps = armar();
    await manejarTexto(ctx(DESCONOCIDO), deps);
    expect(m.responderAyuda).not.toHaveBeenCalled();
    expect(m.enviarMenu).toHaveBeenCalledWith(expect.anything(), deps, TEXTO_NO_ENTENDI);
  });

  it('un no entendido de otra llave no cuenta', async () => {
    m.store.push({ llave_id: '33333333-3333-4333-8333-333333333333', evento: 'texto_no_entendido', creado_en: m.ahora.toISOString() });
    const deps = armar();
    await manejarTexto(ctx(DESCONOCIDO), deps);
    expect(m.responderAyuda).not.toHaveBeenCalled();
  });

  it('si la lectura falla responde como hoy: "No te entendí"', async () => {
    agregar('texto_no_entendido');
    const deps = armar({ fallar: true });
    await manejarTexto(ctx(DESCONOCIDO), deps);
    expect(m.responderAyuda).not.toHaveBeenCalled();
    expect(m.enviarMenu).toHaveBeenCalledWith(expect.anything(), deps, TEXTO_NO_ENTENDI);
  });

  it('"ayuda" escrito responde la ayuda sin IA (aunque haya IA configurada)', async () => {
    const interpretar = vi.fn(async () => null);
    const deps = { ...armar(), ia: { interpretar, compararConQr: vi.fn() } } as unknown as DepsBot;
    await manejarTexto(ctx('ayuda'), deps);
    expect(m.responderAyuda).toHaveBeenCalledOnce();
    expect(interpretar).not.toHaveBeenCalled();
  });
});
