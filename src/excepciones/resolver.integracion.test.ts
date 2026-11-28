/**
 * S-118 contra la base real (solo con S118_INTEGRACION=1 y las variables de
 * Supabase cargadas desde el shell; `pnpm check` la salta).
 *
 * Crea un usuario anónimo y un espacio propios, siembra, y comprueba con la
 * función SQL real: las tres acciones, la segunda resolución, el aislamiento
 * entre dueños, aprobar y rechazar a la vez (10 rondas) y que el intento
 * aprobado paga UNA vez por `confirmarPago` (función de pago real) y otro no.
 * Borra SOLO el usuario que creó (la cascada arrastra sus filas). Telegram va simulado.
 */
import { createClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { crearClienteAdmin } from '@/datos/admin';
import type { EstadoIntento } from '@/datos/tipos-db';
import { llavePorId, type Llave } from '@/datos/llaves';
import type { MotivoExcepcion } from '@/dominio/tipos';
import { sembrarEspacio } from '@/demo/espacio';
import { confirmarPago, sufijoDeSwap } from '@/pagos/confirmar';
import type { ContextoBot, TelegramTolerante } from '@/telegram/contexto';
import { resolverExcepcion } from './resolver';

const activa =
  process.env.S118_INTEGRACION === '1' &&
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) &&
  Boolean(process.env.SUPABASE_SECRET_KEY);

describe.skipIf(!activa)('S-118 contra la base real', () => {
  // Cada llamada al resolver tarda ~1 s contra la base remota.
  vi.setConfig({ testTimeout: 90_000 });
  const db = activa ? crearClienteAdmin() : (null as never);
  const enviados: { chatId: number; texto: string }[] = [];
  const telegram: TelegramTolerante = {
    enviar: async (chatId, texto) => {
      enviados.push({ chatId, texto });
      return null; // chat sintético: el envío "falla"
    },
    editar: async () => false,
    responderCallback: async () => true,
  };
  const ahora = () => new Date();
  let duenoA = '';
  let duenoB = '';
  let llave: Llave;
  const chat = 900_000_000 + Math.floor(Math.random() * 90_000_000);

  async function usuario(): Promise<string> {
    const c = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '', process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '', {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await c.auth.signInAnonymously();
    if (error || !data.user) throw new Error('no se pudo crear el usuario anónimo');
    const ins = await db
      .from('espacios')
      .insert({ dueno_id: data.user.id, expira_en: new Date(Date.now() + 3_600_000).toISOString(), ip_hash: null });
    if (ins.error) throw new Error('no se pudo crear el espacio');
    await sembrarEspacio(data.user.id);
    return data.user.id;
  }

  async function caso(
    dueno: string,
    llaveId: string,
    estado: EstadoIntento = 'en_excepcion',
    motivos: MotivoExcepcion[] = ['supera_tope'],
  ) {
    const i = await db
      .from('intentos_pago')
      .insert({
        dueno_id: dueno,
        llave_id: llaveId,
        qr: {},
        comercio_llave: '@drogueria-san-rafael',
        comercio_nombre: 'DROGUERIA SAN RAFAEL',
        comercio_ciudad: 'Pereira',
        mcc: '5912',
        categoria: 'salud',
        monto_cop: 186_000,
        decision: {},
        estado,
      })
      .select('id')
      .single();
    if (i.error) throw new Error('no se pudo crear el intento');
    const s = await db
      .from('solicitudes_excepcion')
      .insert({
        dueno_id: dueno,
        llave_id: llaveId,
        intento_id: i.data.id,
        motivos_bloqueo: motivos,
        borrador: {},
        borrador_origen: 'plantilla',
      })
      .select('id')
      .single();
    if (s.error) throw new Error('no se pudo crear la solicitud');
    return { intento: i.data.id, solicitud: s.data.id };
  }

  const estados = async (c: { intento: string; solicitud: string }) => ({
    sol: (await db.from('solicitudes_excepcion').select('estado').eq('id', c.solicitud).single()).data?.estado,
    int: (await db.from('intentos_pago').select('estado').eq('id', c.intento).single()).data?.estado,
  });

  const resolver = (dueno: string, solicitudId: string, cuerpo: Parameters<typeof resolverExcepcion>[0]['cuerpo']) =>
    resolverExcepcion({ duenoId: dueno, solicitudId, cuerpo }, { db, telegram, ahora });

  beforeAll(async () => {
    duenoA = await usuario();
    duenoB = await usuario();
    const g = await db.from('llaves').select('id').eq('dueno_id', duenoA).eq('nombre', 'Gloria').single();
    if (g.error) throw new Error('sin Gloria');
    const up = await db.from('llaves').update({ estado: 'activa', telegram_chat_id: chat }).eq('id', g.data.id);
    if (up.error) throw new Error('no se pudo activar a Gloria');
    const l = await llavePorId(g.data.id, { cliente: () => db, log: () => undefined });
    if (!l) throw new Error('sin llave');
    llave = l;
  }, 60_000);

  afterAll(async () => {
    for (const id of [duenoA, duenoB]) {
      if (id) await db.auth.admin.deleteUser(id);
    }
  });

  it('aprobar una vez: solicitud y intento coherentes; segunda vez 409; dueño ajeno 404; auditoría', async () => {
    const c = await caso(duenoA, llave.id);
    expect(await resolver(duenoB, c.solicitud, { accion: 'aprobar_una_vez' })).toEqual({ tipo: 'no_encontrada' });
    expect(await estados(c)).toEqual({ sol: 'pendiente', int: 'en_excepcion' });
    expect(await resolver(duenoA, c.solicitud, { accion: 'aprobar_una_vez' })).toEqual({
      tipo: 'ok',
      estado: 'aprobada_una_vez',
      aviso: 'fallo_envio',
    });
    expect(await estados(c)).toEqual({ sol: 'aprobada_una_vez', int: 'aprobado_excepcion' });
    expect(await resolver(duenoA, c.solicitud, { accion: 'aprobar_una_vez' })).toEqual({ tipo: 'ya_resuelta' });
    expect(await resolver(duenoA, c.solicitud, { accion: 'rechazar' })).toEqual({ tipo: 'ya_resuelta' });
    expect(await estados(c)).toEqual({ sol: 'aprobada_una_vez', int: 'aprobado_excepcion' });
    const aud = await db.from('auditoria').select('actor, datos').eq('dueno_id', duenoA).eq('evento', 'excepcion_resuelta');
    expect(aud.data?.some((f) => f.actor === 'dueno' && (f.datos as { intentoId?: string }).intentoId === c.intento)).toBe(true);
  });

  it('rechazar deja el intento cancelado', async () => {
    const c = await caso(duenoA, llave.id);
    expect((await resolver(duenoA, c.solicitud, { accion: 'rechazar' })).tipo).toBe('ok');
    expect(await estados(c)).toEqual({ sol: 'rechazada', int: 'cancelado' });
  });

  it('id mal formado o inexistente: no_encontrada', async () => {
    expect(await resolver(duenoA, 'no-es-uuid', { accion: 'rechazar' })).toEqual({ tipo: 'no_encontrada' });
    expect(await resolver(duenoA, '00000000-0000-4000-8000-000000000000', { accion: 'rechazar' })).toEqual({ tipo: 'no_encontrada' });
  });

  it('aprobar y rechazar a la vez, 10 rondas: un solo resultado coherente', async () => {
    for (let i = 0; i < 10; i++) {
      const c = await caso(duenoA, llave.id);
      const r = await Promise.all([
        resolver(duenoA, c.solicitud, { accion: 'aprobar_una_vez' }),
        resolver(duenoA, c.solicitud, { accion: 'rechazar' }),
      ]);
      expect(r.map((x) => x.tipo).sort()).toEqual(['ok', 'ya_resuelta']);
      const e = await estados(c);
      const coherente =
        (e.sol === 'aprobada_una_vez' && e.int === 'aprobado_excepcion') || (e.sol === 'rechazada' && e.int === 'cancelado');
      expect(coherente).toBe(true);
    }
  }, 60_000);

  it('subir el límite: motivos no permitidos y valores inválidos no cambian nada', async () => {
    const cat = await caso(duenoA, llave.id, 'en_excepcion', ['categoria_no_permitida']);
    expect(await resolver(duenoA, cat.solicitud, { accion: 'subir_limite', nuevoLimiteCop: 186_000 })).toEqual({
      tipo: 'invalido',
      motivo: 'ACCION_NO_PERMITIDA',
    });
    const c = await caso(duenoA, llave.id);
    for (const valor of [150_000, 100_000, 160_000, 900_000]) {
      expect(await resolver(duenoA, c.solicitud, { accion: 'subir_limite', nuevoLimiteCop: valor })).toEqual({
        tipo: 'invalido',
        motivo: 'LIMITE_INVALIDO',
        minimoCop: 186_000,
        maximoCop: 5_000_000,
      });
    }
    expect(await estados(c)).toEqual({ sol: 'pendiente', int: 'en_excepcion' });
    expect((await llavePorId(llave.id, { cliente: () => db, log: () => undefined }))?.tope_pago_cop).toBe(150_000);
  });

  it('llave congelada tras la solicitud: subir el límite da NO_ALCANZA y no cambia nada', async () => {
    const c = await caso(duenoA, llave.id);
    await db.from('llaves').update({ estado: 'congelada' }).eq('id', llave.id);
    try {
      expect(await resolver(duenoA, c.solicitud, { accion: 'subir_limite', nuevoLimiteCop: 186_000 })).toEqual({
        tipo: 'invalido',
        motivo: 'NO_ALCANZA',
        minimoCop: 186_000,
      });
      expect(await estados(c)).toEqual({ sol: 'pendiente', int: 'en_excepcion' });
      expect((await llavePorId(llave.id, { cliente: () => db, log: () => undefined }))?.tope_pago_cop).toBe(150_000);
    } finally {
      await db.from('llaves').update({ estado: 'activa' }).eq('id', llave.id);
    }
  });

  it('subir el tope a 186.000: intento propuesto y llave con el límite nuevo (se restaura al final)', async () => {
    const c = await caso(duenoA, llave.id);
    try {
      expect(await resolver(duenoA, c.solicitud, { accion: 'subir_limite', nuevoLimiteCop: 186_000 })).toEqual({
        tipo: 'ok',
        estado: 'limite_subido',
        aviso: 'fallo_envio',
      });
      expect(await estados(c)).toEqual({ sol: 'limite_subido', int: 'propuesto' });
      expect((await llavePorId(llave.id, { cliente: () => db, log: () => undefined }))?.tope_pago_cop).toBe(186_000);
    } finally {
      // Devuelve la llave a su regla original para las pruebas siguientes.
      await db.from('llaves').update({ tope_pago_cop: 150_000 }).eq('id', llave.id);
    }
  });

  it('el intento aprobado paga una sola vez con la función real; otro igual no se beneficia', async () => {
    const a = await caso(duenoA, llave.id);
    const otro = await caso(duenoA, llave.id, 'bloqueado');
    await resolver(duenoA, a.solicitud, { accion: 'aprobar_una_vez' });

    const ctx = (id: string) =>
      ({ chatId: chat, llave, mensaje: { message_id: 1 }, callback: { id: 'cb', data: `pagar:${id}` }, datosCallback: id }) as unknown as ContextoBot;
    const deps = { telegram, ahora, db };

    // Intento sin aprobar: no paga.
    await confirmarPago(ctx(otro.intento), otro.intento, deps);
    expect((await estados(otro)).int).not.toBe('pagado');

    // Aprobado: el primer toque recotiza, el segundo paga; un tercero no repite.
    await confirmarPago(ctx(a.intento), a.intento, deps);
    // El botón de la recotización lleva el sufijo de su cotización (S-115); sin él nunca paga.
    const recotizado = await db.from('intentos_pago').select('swap_id').eq('id', a.intento).single();
    const sufijo = sufijoDeSwap(recotizado.data?.swap_id ?? '');
    await confirmarPago(ctx(a.intento), a.intento, deps, sufijo);
    await confirmarPago(ctx(a.intento), a.intento, deps, sufijo);
    expect((await estados(a)).int).toBe('pagado');
    const movs = await db.from('movimientos').select('id, excepcion_id').eq('intento_id', a.intento);
    expect(movs.data).toHaveLength(1);
    expect(movs.data?.[0]?.excepcion_id).toBe(a.solicitud);
    const ajeno = await db.from('movimientos').select('id').eq('intento_id', otro.intento);
    expect(ajeno.data).toHaveLength(0);
  }, 60_000);

  it('llave congelada tras pedir el permiso: aprobar no permite pagar', async () => {
    const c = await caso(duenoA, llave.id);
    await resolver(duenoA, c.solicitud, { accion: 'aprobar_una_vez' });
    await db.from('llaves').update({ estado: 'congelada' }).eq('id', llave.id);
    const ctx = { chatId: chat, llave, mensaje: { message_id: 1 }, callback: { id: 'cb', data: `pagar:${c.intento}` }, datosCallback: c.intento } as unknown as ContextoBot;
    await confirmarPago(ctx, c.intento, { telegram, ahora, db });
    await confirmarPago(ctx, c.intento, { telegram, ahora, db });
    expect((await estados(c)).int).not.toBe('pagado');
    const movs = await db.from('movimientos').select('id').eq('intento_id', c.intento);
    expect(movs.data).toHaveLength(0);
  }, 60_000);
});
