/**
 * S-145 contra la base real (solo con S145_INTEGRACION=1, las variables de
 * Supabase cargadas desde el shell y la migración 20261128000700_esperas.sql
 * aplicada; `pnpm check` la salta). Telegram es un doble: no sale ningún mensaje.
 *
 * Crea un usuario anónimo y su espacio, una llave con un chat sintético, un
 * intento `propuesto` y una conversación `esperando_monto`, y corre 5 barridos a
 * la vez a los 301 s y otros 5 a los 901 s (reloj adelantado). El barrido va
 * limitado a ese espacio (`soloDuenos`), así que no toca datos de nadie más.
 * Borra SOLO el usuario que creó (la cascada arrastra sus filas).
 */
import { createClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { crearClienteAdmin } from '@/datos/admin';
import type { TelegramTolerante } from '@/telegram/contexto';
import { barrerEsperas, type ResultadoBarrido } from './barrido';

const activa =
  process.env.S145_INTEGRACION === '1' &&
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) &&
  Boolean(process.env.SUPABASE_SECRET_KEY);

describe.skipIf(!activa)('S-145 contra la base real: barridos simultáneos', () => {
  const db = activa ? crearClienteAdmin() : (null as never);
  const enviados: { chatId: number; texto: string }[] = [];
  const editados: number[] = [];
  const telegram: Pick<TelegramTolerante, 'enviar' | 'editar'> = {
    enviar: async (chatId, texto) => {
      enviados.push({ chatId, texto });
      return { messageId: 1 };
    },
    editar: async (_chat, id) => {
      editados.push(id);
      return true;
    },
  };
  const chat = 900_000_000 + Math.floor(Math.random() * 90_000_000);
  let dueno = '';
  let intentoId = '';
  let migracion = false;
  const creadoEn = Date.now();
  let inicio = 0;

  beforeAll(async () => {
    // Sin la migración (columnas nuevas) la prueba no tiene sentido: se omite.
    const sonda = await db.from('conversaciones').select('recordado_en, creado_en').limit(1);
    migracion = !sonda.error;
    if (!migracion) return;

    const anon = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '', process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '', {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await anon.auth.signInAnonymously();
    if (error || !data.user) throw new Error('no se pudo crear el usuario anónimo');
    dueno = data.user.id;
    const e = await db.from('espacios').insert({ dueno_id: dueno, expira_en: new Date(creadoEn + 7_200_000).toISOString(), ip_hash: null });
    if (e.error) throw new Error('no se pudo crear el espacio');
    const d = await db.from('duenos').insert({ id: dueno, nombre: 'Camilo', ciudad: 'Bogotá', pais: 'CO' });
    if (d.error) throw new Error('no se pudo crear el dueño');
    const l = await db
      .from('llaves')
      .insert({
        dueno_id: dueno,
        nombre: 'Gloria',
        relacion: 'mamá',
        ciudad: 'Pereira',
        estado: 'activa',
        telegram_chat_id: chat,
        cupo_cop: 800_000,
        tope_pago_cop: 150_000,
        max_pagos_dia: 3,
      })
      .select('id')
      .single();
    if (l.error) throw new Error('no se pudo crear la llave');
    const i = await db
      .from('intentos_pago')
      .insert({
        dueno_id: dueno,
        llave_id: l.data.id,
        qr: {},
        comercio_llave: '@tienda-don-jose',
        comercio_nombre: 'TIENDA DON JOSE',
        comercio_ciudad: 'Pereira',
        mcc: '5411',
        categoria: 'mercado',
        monto_cop: 35_000,
        decision: { tipo: 'permitido', avisos: [] },
        estado: 'propuesto',
        telegram_message_id: 777,
      })
      .select('id, creado_en')
      .single();
    if (i.error) throw new Error('no se pudo crear el intento');
    intentoId = i.data.id;
    const c = await db.from('conversaciones').insert({
      chat_id: chat,
      dueno_id: dueno,
      estado: 'esperando_monto',
      contexto: { cadena: 'x', textoPersona: null, fallos: 0 },
      expira_en: new Date(creadoEn + 3_600_000).toISOString(),
    }).select('creado_en').single();
    if (c.error) throw new Error('no se pudo crear la conversación');
    // El reloj del barrido parte de la hora que escribió la base (la espera más nueva).
    inicio = Math.max(Date.parse(i.data.creado_en), Date.parse(c.data.creado_en));
  }, 60_000);

  afterAll(async () => {
    if (dueno) await db.auth.admin.deleteUser(dueno);
  }, 60_000);

  const cincoALaVez = async (segundos: number): Promise<ResultadoBarrido> => {
    const ahora = new Date(inicio + segundos * 1000);
    const rs = await Promise.all(
      Array.from({ length: 5 }, () => barrerEsperas({ db, telegram, ahora: () => ahora, log: () => undefined }, { soloDuenos: [dueno] })),
    );
    return rs.reduce((a, r) => ({ recordatorios: a.recordatorios + r.recordatorios, cierres: a.cierres + r.cierres, avisos: a.avisos + r.avisos }), {
      recordatorios: 0,
      cierres: 0,
      avisos: 0,
    });
  };

  it('5 barridos simultáneos: un recordatorio y un cierre por espera en total', async (ctx) => {
    if (!migracion) ctx.skip();
    expect(await cincoALaVez(301)).toEqual({ recordatorios: 2, cierres: 0, avisos: 0 });
    expect(await cincoALaVez(901)).toEqual({ recordatorios: 0, cierres: 2, avisos: 0 });
    expect(await cincoALaVez(960)).toEqual({ recordatorios: 0, cierres: 0, avisos: 0 });
    expect(enviados.filter((e) => e.chatId === chat)).toHaveLength(4);
    expect(editados).toEqual([777]);

    const i = await db.from('intentos_pago').select('estado, recordado_en, cerrado_por_espera_en').eq('id', intentoId).single();
    expect(i.data?.estado).toBe('cancelado');
    expect(i.data?.recordado_en).not.toBeNull();
    expect(i.data?.cerrado_por_espera_en).not.toBeNull();
    const c = await db.from('conversaciones').select('chat_id').eq('chat_id', chat);
    expect(c.data).toEqual([]);
    const a = await db.from('auditoria').select('evento').eq('dueno_id', dueno).in('evento', ['espera_recordatorio', 'espera_cierre']);
    expect((a.data ?? []).map((f) => f.evento).sort()).toEqual([
      'espera_cierre',
      'espera_cierre',
      'espera_recordatorio',
      'espera_recordatorio',
    ]);
  }, 120_000);
});
