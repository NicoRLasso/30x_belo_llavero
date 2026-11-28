import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClienteAdmin } from '@/datos/admin';

vi.mock('server-only', () => ({}));
const m = vi.hoisted(() => ({ llavePorChat: vi.fn() }));
vi.mock('@/datos/llaves', () => ({ llavePorChat: m.llavePorChat }));

const { conversaciones, ErrorConversacion } = await import('./conversacion');

const AHORA = new Date('2026-11-28T12:00:00Z');
const DUENO = '22222222-2222-4222-8222-222222222222';

function dbFalsa(fila: unknown) {
  const maybeSingle = vi.fn().mockResolvedValue({ data: fila, error: null });
  const upsert = vi.fn().mockResolvedValue({ error: null });
  const eqDelete = vi.fn().mockResolvedValue({ error: null });
  const db = {
    from: vi.fn(() => ({
      select: () => ({ eq: () => ({ maybeSingle }) }),
      upsert,
      delete: () => ({ eq: eqDelete }),
    })),
  } as unknown as ClienteAdmin;
  return { db, upsert, eqDelete };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  m.llavePorChat.mockResolvedValue({ dueno_id: DUENO });
});

describe('conversaciones', () => {
  it('leer devuelve la conversación vigente', async () => {
    const { db } = dbFalsa({ estado: 'esperando_monto', contexto: { intento: 'a' }, expira_en: '2026-11-28T12:05:00Z' });
    const c = await conversaciones({ db, ahora: () => AHORA }).leer(1);
    expect(c).toEqual({ estado: 'esperando_monto', contexto: { intento: 'a' }, expiraEn: new Date('2026-11-28T12:05:00Z') });
  });

  it('vencida (o justo en el límite) = inexistente', async () => {
    for (const expira of ['2026-11-28T11:59:59Z', '2026-11-28T12:00:00Z']) {
      const { db } = dbFalsa({ estado: 'esperando_motivo', contexto: {}, expira_en: expira });
      await expect(conversaciones({ db, ahora: () => AHORA }).leer(1)).resolves.toBeNull();
    }
  });

  it('fila con estado desconocido = inexistente', async () => {
    const { db } = dbFalsa({ estado: 'otro', contexto: {}, expira_en: '2026-11-28T13:00:00Z' });
    await expect(conversaciones({ db, ahora: () => AHORA }).leer(1)).resolves.toBeNull();
  });

  it('fijar guarda con el dueño de la llave, vence en 20 minutos por defecto y reinicia la espera (S-145)', async () => {
    const { db, upsert } = dbFalsa(null);
    await conversaciones({ db, ahora: () => AHORA }).fijar(7, 'esperando_monto', { intento: 'b' });
    expect(upsert).toHaveBeenCalledWith(
      {
        chat_id: 7,
        dueno_id: DUENO,
        estado: 'esperando_monto',
        contexto: { intento: 'b' },
        expira_en: '2026-11-28T12:20:00.000Z',
        creado_en: '2026-11-28T12:00:00.000Z',
        recordado_en: null,
      },
      { onConflict: 'chat_id' },
    );
  });

  it('fijar otra vez (por ejemplo tras un valor inválido) reinicia creado_en y borra recordado_en', async () => {
    const { db, upsert } = dbFalsa(null);
    let ahora = AHORA;
    const c = conversaciones({ db, ahora: () => ahora });
    await c.fijar(7, 'esperando_monto', { fallos: 0 });
    ahora = new Date(AHORA.getTime() + 400_000);
    await c.fijar(7, 'esperando_monto', { fallos: 1 });
    expect(upsert).toHaveBeenLastCalledWith(
      expect.objectContaining({ creado_en: '2026-11-28T12:06:40.000Z', recordado_en: null }),
      { onConflict: 'chat_id' },
    );
  });

  it('fijar sin llave o con minutos inválidos lanza', async () => {
    const { db } = dbFalsa(null);
    const c = conversaciones({ db, ahora: () => AHORA });
    await expect(c.fijar(7, 'esperando_monto', {}, 0)).rejects.toBeInstanceOf(ErrorConversacion);
    m.llavePorChat.mockResolvedValue(null);
    await expect(c.fijar(7, 'esperando_monto', {})).rejects.toThrow('El chat no tiene una llave.');
  });

  it('borrar elimina por chat', async () => {
    const { db, eqDelete } = dbFalsa(null);
    await conversaciones({ db, ahora: () => AHORA }).borrar(7);
    expect(eqDelete).toHaveBeenCalledWith('chat_id', 7);
  });
});
