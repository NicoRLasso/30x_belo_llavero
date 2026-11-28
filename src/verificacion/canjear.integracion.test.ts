/**
 * S-167 contra la base real (solo con S167_INTEGRACION=1 y las variables de
 * Supabase cargadas desde el shell; `pnpm check` la salta). Telegram es un doble:
 * no sale ningún mensaje.
 *
 * Cada prueba crea su propio usuario anónimo y su espacio (`sembrar_espacio`),
 * activa a Gloria con un chat sintético, crea el intento y el enlace con
 * `crearEnlace` (S-166) y canjea con `confirmarEnlace` / `consultarEnlace`
 * (pago real por `confirmarPago` y la función SQL). Al terminar borra SOLO los
 * usuarios que creó (la cascada arrastra sus filas). Cada RPC tarda ~1 s.
 */
import { createClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { crearClienteAdmin } from '@/datos/admin';
import type { EstadoIntento } from '@/datos/tipos-db';
import { sembrarEspacio } from '@/demo/espacio';
import { barrerEsperas } from '@/esperas/barrido';
import { resolverExcepcion } from '@/excepciones/resolver';
import type { Boton } from '@/telegram/cliente';
import type { TelegramTolerante } from '@/telegram/contexto';
import { comprobante } from '@/telegram/plantillas/pago';
import { confirmarEnlace, consultarEnlace } from './canjear';
import { crearEnlace } from './tokens';

const activa =
  process.env.S167_INTEGRACION === '1' &&
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) &&
  Boolean(process.env.SUPABASE_SECRET_KEY);

const MENSAJE_ENLACE = 4242;

interface Llamada {
  tipo: 'enviar' | 'editar';
  chatId: number;
  messageId: number | null;
  texto: string;
  botones: Boton[][] | undefined;
}

describe.skipIf(!activa)('S-167 contra la base real', () => {
  vi.setConfig({ testTimeout: 240_000, hookTimeout: 120_000 });
  const db = activa ? crearClienteAdmin() : (null as never);

  beforeEach(() => {
    vi.stubEnv('VERIFICACION_SIMULADA', '1');
    return () => vi.unstubAllEnvs();
  });

  function telegramDoble(): { telegram: TelegramTolerante; llamadas: Llamada[] } {
    const llamadas: Llamada[] = [];
    let siguiente = 10_000;
    return {
      llamadas,
      telegram: {
        enviar: async (chatId, texto, botones) => {
          llamadas.push({ tipo: 'enviar', chatId, messageId: null, texto, botones });
          return { messageId: siguiente++ };
        },
        editar: async (chatId, messageId, texto, botones) => {
          llamadas.push({ tipo: 'editar', chatId, messageId, texto, botones });
          return true;
        },
        responderCallback: async () => true,
      },
    };
  }

  /** Usuario anónimo + espacio vigente + datos de muestra + Gloria activa en un chat sintético. */
  async function espacio(): Promise<{ dueno: string; llave: string; chat: number }> {
    const c = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '', process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '', {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await c.auth.signInAnonymously();
    if (error || !data.user) throw new Error('no se pudo crear el usuario anónimo');
    const dueno = data.user.id;
    const ins = await db.from('espacios').insert({ dueno_id: dueno, expira_en: new Date(Date.now() + 3_600_000).toISOString(), ip_hash: null });
    if (ins.error) throw new Error('no se pudo crear el espacio');
    await sembrarEspacio(dueno);
    const chat = 900_000_000 + Math.floor(Math.random() * 90_000_000);
    const g = await db.from('llaves').select('id').eq('dueno_id', dueno).eq('nombre', 'Gloria').single();
    if (g.error) throw new Error('sin Gloria');
    const up = await db.from('llaves').update({ estado: 'activa', telegram_chat_id: chat }).eq('id', g.data.id);
    if (up.error) throw new Error('no se pudo activar a Gloria');
    return { dueno, llave: g.data.id, chat };
  }

  async function intento(
    dueno: string,
    llave: string,
    monto = 35_000,
    estado: EstadoIntento = 'propuesto',
    decision: { tipo: string; motivos?: string[]; avisos: string[] } = { tipo: 'permitido', avisos: [] },
  ) {
    const i = await db
      .from('intentos_pago')
      .insert({
        dueno_id: dueno,
        llave_id: llave,
        qr: {},
        comercio_llave: '@tienda-don-jose',
        comercio_nombre: 'TIENDA DON JOSE',
        comercio_ciudad: 'Pereira',
        mcc: '5411',
        categoria: monto > 150_000 ? 'salud' : 'mercado',
        monto_cop: monto,
        decision,
        estado,
        telegram_message_id: 777,
      })
      .select('id, creado_en')
      .single();
    if (i.error) throw new Error('no se pudo crear el intento');
    return { id: i.data.id, creadoEn: Date.parse(i.data.creado_en) };
  }

  async function enlace(e: { dueno: string; llave: string; chat: number }, intentoId: string) {
    const r = await crearEnlace(db, { duenoId: e.dueno, llaveId: e.llave, intentoId, chatId: e.chat, sufijo: null, ahora: new Date() });
    const up = await db.from('verificaciones_pago').update({ telegram_message_id: MENSAJE_ENLACE }).eq('id', r.id);
    if (up.error) throw new Error('no se pudo guardar el mensaje del enlace');
    return r;
  }

  const contar = async (tabla: 'movimientos' | 'belo_pagos', intentoId: string): Promise<number> => {
    const r = await db.from(tabla).select('id').eq('intento_id', intentoId);
    if (r.error) throw new Error(`no se pudo leer ${tabla}`);
    return r.data.length;
  };

  const estadoDe = async (id: string) => (await db.from('intentos_pago').select('estado').eq('id', id).single()).data?.estado;

  async function limpiar(...duenos: string[]): Promise<void> {
    for (const d of duenos) if (d) await db.auth.admin.deleteUser(d);
  }

  it('10 confirmaciones simultáneas con el mismo token: un pago, una fila en belo_pagos y en movimientos; reabrir → ya_pagado; el chat ve el comprobante', async () => {
    const e = await espacio();
    try {
      const { telegram, llamadas } = telegramDoble();
      const deps = { db, telegram, ahora: () => new Date() };
      const i = await intento(e.dueno, e.llave);
      const { token } = await enlace(e, i.id);

      expect((await consultarEnlace(token, deps)).estado).toBe('listo');
      // Sin cotización: el primer toque recotiza (edita el mensaje del enlace) y no paga.
      expect((await confirmarEnlace(token, deps)).estado).toBe('recotizado');
      expect(await contar('movimientos', i.id)).toBe(0);
      expect(llamadas.at(-1)).toMatchObject({ tipo: 'editar', chatId: e.chat, messageId: MENSAJE_ENLACE });
      llamadas.length = 0;

      const r = await Promise.all(Array.from({ length: 10 }, () => confirmarEnlace(token, deps)));
      const estados = r.map((x) => x.estado);
      expect(estados.filter((s) => s === 'pagado')).toHaveLength(1);
      expect(estados.every((s) => s === 'pagado' || s === 'error' || s === 'ya_pagado')).toBe(true);
      expect(await contar('belo_pagos', i.id)).toBe(1);
      expect(await contar('movimientos', i.id)).toBe(1);
      expect(await estadoDe(i.id)).toBe('pagado');

      // El comprobante reemplaza el mensaje del enlace (sin botones) y luego llega el cupo, al chat de la fila.
      const mov = await db.from('movimientos').select('id').eq('intento_id', i.id).single();
      const comp = llamadas.find((l) => l.tipo === 'editar');
      expect(comp).toMatchObject({ chatId: e.chat, messageId: MENSAJE_ENLACE, botones: undefined });
      expect(comp?.texto).toBe(comprobante({ montoCop: 35_000, comercioNombre: 'TIENDA DON JOSE', movimientoId: mov.data?.id ?? '' }));
      const cupo = llamadas.find((l) => l.tipo === 'enviar' && l.texto.startsWith('Te quedan '));
      expect(cupo?.chatId).toBe(e.chat);

      // Abrir otra vez: ya_pagado, sin movimiento nuevo.
      expect(await confirmarEnlace(token, deps)).toEqual({ estado: 'ya_pagado' });
      expect(await consultarEnlace(token, deps)).toEqual({ estado: 'ya_pagado' });
      expect(await contar('movimientos', i.id)).toBe(1);
      const fila = await db.from('verificaciones_pago').select('usado_en, resultado, en_uso_hasta').eq('intento_id', i.id).single();
      expect(fila.data).toMatchObject({ resultado: 'pagado', en_uso_hasta: null });
      expect(fila.data?.usado_en).not.toBeNull();
    } finally {
      await limpiar(e.dueno);
    }
  });

  it('intento cancelado por el barrido de esperas (reloj a +901 s) antes de confirmar → cancelado, 0 movimientos', async () => {
    const e = await espacio();
    try {
      const { telegram } = telegramDoble();
      const deps = { db, telegram, ahora: () => new Date() };
      const i = await intento(e.dueno, e.llave);
      const { token } = await enlace(e, i.id);
      const tarde = new Date(i.creadoEn + 901_000);
      await barrerEsperas({ db, telegram, ahora: () => tarde, log: () => undefined }, { soloDuenos: [e.dueno] });
      expect(await estadoDe(i.id)).toBe('cancelado');
      expect(await consultarEnlace(token, deps)).toEqual({ estado: 'cancelado' });
      expect(await confirmarEnlace(token, deps)).toEqual({ estado: 'cancelado' });
      expect(await contar('movimientos', i.id)).toBe(0);
    } finally {
      await limpiar(e.dueno);
    }
  });

  it('intento aprobado_excepcion (vía resolverExcepcion) → el enlace paga una vez, con la excepción aplicada', async () => {
    const e = await espacio();
    try {
      const { telegram } = telegramDoble();
      const deps = { db, telegram, ahora: () => new Date() };
      const i = await intento(e.dueno, e.llave, 120_000, 'en_excepcion');
      // Un tope por pago por debajo del monto: solo la excepción lo deja pasar.
      const tope = await db.from('llaves').update({ tope_pago_cop: 100_000 }).eq('id', e.llave);
      if (tope.error) throw new Error('no se pudo fijar el tope');
      const s = await db
        .from('solicitudes_excepcion')
        .insert({ dueno_id: e.dueno, llave_id: e.llave, intento_id: i.id, motivos_bloqueo: ['supera_tope'], borrador: {}, borrador_origen: 'plantilla' })
        .select('id')
        .single();
      if (s.error) throw new Error('no se pudo crear la solicitud');
      const res = await resolverExcepcion({ duenoId: e.dueno, solicitudId: s.data.id, cuerpo: { accion: 'aprobar_una_vez' } }, { db, telegram, ahora: () => new Date() });
      expect(res.tipo).toBe('ok');
      expect(await estadoDe(i.id)).toBe('aprobado_excepcion');

      const { token } = await enlace(e, i.id);
      expect((await consultarEnlace(token, deps)).estado).toBe('listo');
      // Fix S-167: sin cotización previa, el PRIMER Confirmar paga (reintento único dentro del canje).
      expect(await confirmarEnlace(token, deps)).toEqual({ estado: 'pagado', comercio: 'Tienda Don Jose', montoCop: 120_000 });
      expect(await confirmarEnlace(token, deps)).toEqual({ estado: 'ya_pagado' });
      const movs = await db.from('movimientos').select('id, excepcion_id').eq('intento_id', i.id);
      expect(movs.data).toHaveLength(1);
      expect(movs.data?.[0]?.excepcion_id).toBe(s.data.id);
    } finally {
      await limpiar(e.dueno);
    }
  });

  it('fix S-167: excepción aprobada "esta vez" ($186.000 sobre un tope de $150.000) → el PRIMER Confirmar paga una vez y el chat no ve "Toca Pagar"', async () => {
    const e = await espacio();
    try {
      const { telegram, llamadas } = telegramDoble();
      const deps = { db, telegram, ahora: () => new Date() };
      const tope = await db.from('llaves').update({ tope_pago_cop: 150_000 }).eq('id', e.llave);
      if (tope.error) throw new Error('no se pudo fijar el tope');
      // Lo que deja `proponer.ts` en un pago que requiere excepción: sin cotización.
      const i = await intento(e.dueno, e.llave, 186_000, 'en_excepcion', { tipo: 'requiere_excepcion', motivos: ['supera_tope'], avisos: [] });
      const s = await db
        .from('solicitudes_excepcion')
        .insert({ dueno_id: e.dueno, llave_id: e.llave, intento_id: i.id, motivos_bloqueo: ['supera_tope'], borrador: {}, borrador_origen: 'plantilla' })
        .select('id')
        .single();
      if (s.error) throw new Error('no se pudo crear la solicitud');
      const res = await resolverExcepcion({ duenoId: e.dueno, solicitudId: s.data.id, cuerpo: { accion: 'aprobar_una_vez' } }, { db, telegram, ahora: () => new Date() });
      expect(res.tipo).toBe('ok');
      llamadas.length = 0;

      const { token } = await enlace(e, i.id);
      expect(await confirmarEnlace(token, deps)).toEqual({ estado: 'pagado', comercio: 'Tienda Don Jose', montoCop: 186_000 });
      expect(await contar('belo_pagos', i.id)).toBe(1);
      expect(await contar('movimientos', i.id)).toBe(1);
      expect(llamadas.some((l) => l.texto.includes('Actualicé la cotización'))).toBe(false);
      expect(llamadas.find((l) => l.tipo === 'editar')).toMatchObject({ messageId: MENSAJE_ENLACE, botones: undefined });
      expect(await confirmarEnlace(token, deps)).toEqual({ estado: 'ya_pagado' });
      expect(await contar('movimientos', i.id)).toBe(1);
    } finally {
      await limpiar(e.dueno);
    }
  });

  it('aislamiento: el token del espacio A no consulta ni paga nada del espacio B', async () => {
    const a = await espacio();
    const b = await espacio();
    try {
      const { telegram, llamadas } = telegramDoble();
      const deps = { db, telegram, ahora: () => new Date() };
      const ia = await intento(a.dueno, a.llave);
      const ib = await intento(b.dueno, b.llave);
      // Un enlace de A apuntando (manipulado) al intento de B: fila de A con el intento de B.
      const { token } = await enlace(a, ia.id);
      const cambio = await db.from('verificaciones_pago').update({ intento_id: ib.id }).eq('intento_id', ia.id);
      if (cambio.error) throw new Error('no se pudo manipular el enlace');
      expect(await consultarEnlace(token, deps)).toEqual({ estado: 'invalido' });
      expect(await confirmarEnlace(token, deps)).toEqual({ estado: 'invalido' });
      // Una fila con dueño de B y la llave de A tampoco sirve.
      const otro = await crearEnlace(db, { duenoId: b.dueno, llaveId: a.llave, intentoId: ia.id, chatId: a.chat, sufijo: null, ahora: new Date() });
      expect(await consultarEnlace(otro.token, deps)).toEqual({ estado: 'invalido' });
      expect(await confirmarEnlace(otro.token, deps)).toEqual({ estado: 'invalido' });
      expect(await estadoDe(ib.id)).toBe('propuesto');
      expect(await estadoDe(ia.id)).toBe('propuesto');
      expect(await contar('movimientos', ib.id)).toBe(0);
      expect(await contar('movimientos', ia.id)).toBe(0);
      expect(llamadas).toHaveLength(0);
      // Y el token de A, sano, solo devuelve datos de A.
      const sano = await enlace(a, ia.id);
      const r = await consultarEnlace(sano.token, deps);
      expect(r).toMatchObject({ estado: 'listo', montoCop: 35_000 });
    } finally {
      await limpiar(a.dueno, b.dueno);
    }
  });
});
