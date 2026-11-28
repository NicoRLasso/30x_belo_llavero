import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const { crearEnlace, ErrorEnlace, FORMATO_TOKEN, generarToken, hashDeToken, VIGENCIA_ENLACE_S } = await import('./tokens');
const { AHORA, CHAT, DUENO, INTENTO, LLAVE, montarEscenario, verificaciones } = await import('./testing/escenario');

const datos = (over: Partial<Parameters<typeof crearEnlace>[1]> = {}) => ({
  duenoId: DUENO,
  llaveId: LLAVE,
  intentoId: INTENTO,
  chatId: CHAT,
  sufijo: null,
  ahora: AHORA,
  ...over,
});

describe('generarToken y hashDeToken', () => {
  it('el token son 43 caracteres base64url y mil tokens son distintos', () => {
    const tokens = Array.from({ length: 1000 }, () => generarToken());
    for (const t of tokens) expect(t).toMatch(FORMATO_TOKEN);
    expect(new Set(tokens).size).toBe(1000);
  });

  it('el hash es sha256 en hex (vector conocido)', () => {
    expect(hashDeToken('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    const t = generarToken();
    expect(hashDeToken(t)).toBe(createHash('sha256').update(t).digest('hex'));
    expect(hashDeToken(t)).toMatch(/^[0-9a-f]{64}$/);
  });

  it('la vigencia es de 10 minutos', () => {
    expect(VIGENCIA_ENLACE_S).toBe(600);
  });
});

describe('crearEnlace', () => {
  it('inserta la fila con el hash, el sufijo, el chat y expira_en = ahora + 600 s; devuelve el token en claro', async () => {
    const { db, deps } = montarEscenario();
    const r = await crearEnlace(deps.db, datos({ sufijo: '0a1b2c3d' }));
    expect(r.token).toMatch(FORMATO_TOKEN);
    const filas = verificaciones(db);
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({
      id: r.id,
      dueno_id: DUENO,
      llave_id: LLAVE,
      intento_id: INTENTO,
      chat_id: CHAT,
      token_hash: hashDeToken(r.token),
      sufijo: '0a1b2c3d',
      expira_en: new Date(AHORA.getTime() + 600_000).toISOString(),
      usado_en: null,
    });
    // El token en claro no queda en ninguna columna.
    expect(JSON.stringify(filas)).not.toContain(r.token);
  });

  it('un segundo enlace del mismo intento reemplaza al primero; solo el segundo queda vigente', async () => {
    const { db, deps } = montarEscenario();
    const a = await crearEnlace(deps.db, datos());
    const b = await crearEnlace(deps.db, datos());
    const filas = verificaciones(db);
    const fa = filas.find((f) => f.id === a.id);
    const fb = filas.find((f) => f.id === b.id);
    expect(fa?.usado_en).toBe(AHORA.toISOString());
    expect(fa?.resultado).toBe('reemplazado');
    expect(fb?.usado_en).toBeNull();
    expect(filas.filter((f) => f.usado_en === null)).toHaveLength(1);
  });

  it('no reemplaza un enlace en canje (en_uso_hasta > ahora); sí uno con la reserva vencida', async () => {
    const { db, deps } = montarEscenario();
    const enCanje = await crearEnlace(deps.db, datos());
    const vencida = await crearEnlace(deps.db, datos());
    // Simula dos reservas de S-167: una vigente y otra ya vencida (ambas sin usar).
    for (const f of verificaciones(db)) {
      f.usado_en = null;
      f.resultado = null;
      f.en_uso_hasta =
        f.id === enCanje.id ? new Date(AHORA.getTime() + 20_000).toISOString() : new Date(AHORA.getTime() - 1_000).toISOString();
    }
    await crearEnlace(deps.db, datos());
    const filas = verificaciones(db);
    expect(filas.find((f) => f.id === enCanje.id)).toMatchObject({ usado_en: null, resultado: null });
    expect(filas.find((f) => f.id === vencida.id)).toMatchObject({ resultado: 'reemplazado' });
  });

  it('no toca enlaces de otros intentos', async () => {
    const { db, deps } = montarEscenario();
    const otro = '99999999-9999-4999-8999-999999999999';
    const a = await crearEnlace(deps.db, datos({ intentoId: otro }));
    await crearEnlace(deps.db, datos());
    expect(verificaciones(db).find((f) => f.id === a.id)?.usado_en).toBeNull();
  });

  it('datos inválidos (ids, sufijo, fecha) lanzan ErrorEnlace sin escribir', async () => {
    const { db, deps } = montarEscenario();
    for (const malo of [
      datos({ intentoId: 'x' }),
      datos({ sufijo: 'XYZ' }),
      datos({ chatId: 1.5 }),
      datos({ ahora: new Date('no') }),
    ]) {
      await expect(crearEnlace(deps.db, malo)).rejects.toBeInstanceOf(ErrorEnlace);
    }
    expect(db.escrituras).toEqual([]);
  });
});
