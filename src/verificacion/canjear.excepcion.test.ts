/**
 * Fix S-167 (prueba real en Telegram, 28-nov): un pago por EXCEPCIÓN aprobada
 * nunca tuvo cotización (`proponer.ts` solo cotiza si está permitido y
 * `resolver.ts` no cotiza), así que el primer Confirmar de la página caía
 * siempre en `recotizado`. Con el `confirmarPago` REAL, la base en memoria y el
 * gateway simulado de la batería: el PRIMER Confirmar paga, una sola vez, y el
 * chat no muestra "Actualicé la cotización… Toca Pagar".
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Boton } from '@/telegram/cliente';
import type { DepsBot } from '@/telegram/contexto';

vi.mock('server-only', () => ({}));

const { AHORA, CHAT_ID, DUENO_ID, LLAVE_ID, crearEntorno } = await import('@/seguridad/dobles');
const { confirmarEnlace, consultarEnlace } = await import('./canjear');
const { crearEnlace } = await import('./tokens');
const { comprobante } = await import('@/telegram/plantillas/pago');

const INTENTO = '99999999-9999-4999-8999-999999999991';
const MENSAJE_ENLACE = 500;
const MONTO = 186_000; // supera el tope de 150.000 de la llave del entorno

interface Llamada {
  tipo: 'enviar' | 'editar';
  messageId: number | null;
  texto: string;
  botones: Boton[][] | undefined;
}

beforeEach(() => {
  vi.stubEnv('VERIFICACION_SIMULADA', '1');
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

async function montar(opc: { estado: 'aprobado_excepcion' | 'propuesto'; topeLlave?: number }) {
  const sinIa = { interpretar: async () => null, compararConQr: async () => null } as never;
  const e = crearEntorno(sinIa, { chat: 'con_llave' });
  if (opc.topeLlave !== undefined) {
    for (const f of e.db.filas('llaves')) if (f.id === LLAVE_ID) f.tope_pago_cop = opc.topeLlave;
  }
  e.db.sembrar('espacios', { dueno_id: DUENO_ID, expira_en: new Date(AHORA.getTime() + 3_600_000).toISOString() });
  e.db.sembrar('intentos_pago', {
    id: INTENTO,
    dueno_id: DUENO_ID,
    llave_id: LLAVE_ID,
    qr: {},
    comercio_llave: 'SEG0000021',
    comercio_nombre: 'DROGUERIA SAN RAFAEL',
    comercio_ciudad: 'PEREIRA',
    mcc: '5912',
    categoria: 'salud',
    monto_cop: MONTO,
    qr_trxid: null,
    // Lo que deja `proponer.ts` en un pago que requiere excepción: sin cotización.
    decision: { tipo: 'requiere_excepcion', motivos: ['supera_tope'], avisos: [], cupoRestanteCop: 782_000 },
    swap_id: null,
    estado: opc.estado,
    texto_persona: null,
    telegram_message_id: 10,
    creado_en: AHORA.toISOString(),
  });
  // El botón Pagar del aviso de aprobación (`resolver.ts`) no lleva sufijo.
  const { id, token } = await crearEnlace(e.db as never, {
    duenoId: DUENO_ID,
    llaveId: LLAVE_ID,
    intentoId: INTENTO,
    chatId: CHAT_ID,
    sufijo: null,
    ahora: AHORA,
  });
  await e.db.from('verificaciones_pago').update({ telegram_message_id: MENSAJE_ENLACE }).eq('id', id);

  const llamadas: Llamada[] = [];
  let siguiente = 900;
  const telegram: DepsBot['telegram'] = {
    async enviar(_chatId, texto, botones) {
      llamadas.push({ tipo: 'enviar', messageId: null, texto, botones });
      return { messageId: siguiente++ };
    },
    async editar(_chatId, messageId, texto, botones) {
      llamadas.push({ tipo: 'editar', messageId, texto, botones });
      return true;
    },
    async responderCallback() {
      return true;
    },
  };
  const deps = { ...e.deps, telegram };
  const intento = () => e.db.filas('intentos_pago').find((f) => f.id === INTENTO);
  return { e, deps, token, llamadas, intento };
}

describe('excepción aprobada: el primer Confirmar paga', () => {
  it('aprobado "esta vez" (sin cotización): paga al primer Confirmar, una vez, sin "Actualicé la cotización" en el chat', async () => {
    const { e, deps, token, llamadas, intento } = await montar({ estado: 'aprobado_excepcion' });
    expect(await consultarEnlace(token, deps)).toMatchObject({ estado: 'listo', montoCop: MONTO });

    expect(await confirmarEnlace(token, deps)).toEqual({ estado: 'pagado', comercio: 'Drogueria San Rafael', montoCop: MONTO });
    expect(e.pagosEjecutados).toHaveLength(1);
    expect(e.pagosEjecutados[0]?.claveIdempotencia).toBe(`intento:${INTENTO}`);
    // Pagó con la cotización fresca que se acaba de crear (la única).
    expect(e.db.filas('belo_swaps').filter((s) => s.estado === 'usado').map((s) => s.id)).toEqual([intento()?.swap_id]);
    expect(intento()?.estado).toBe('pagado');
    expect(e.db.filas('movimientos').filter((f) => f.monto_cop === MONTO)).toHaveLength(1);

    // Chat: ni el texto de recotización ni un botón Pagar; el mensaje del enlace pasa al comprobante.
    expect(llamadas.some((l) => l.texto.includes('Actualicé la cotización'))).toBe(false);
    expect(llamadas.some((l) => (l.botones ?? []).flat().some((b) => b.datos?.startsWith('pagar:')))).toBe(false);
    const auditado = e.db.filas('auditoria').find((f) => f.evento === 'pago_ejecutado')?.datos as { movimientoId?: string } | undefined;
    expect(llamadas[0]).toEqual({
      tipo: 'editar',
      messageId: MENSAJE_ENLACE,
      texto: comprobante({ montoCop: MONTO, comercioNombre: 'DROGUERIA SAN RAFAEL', movimientoId: String(auditado?.movimientoId) }),
      botones: undefined,
    });

    // Reabrir o volver a confirmar no paga otra vez.
    expect(await confirmarEnlace(token, deps)).toEqual({ estado: 'ya_pagado' });
    expect(e.pagosEjecutados).toHaveLength(1);
  });

  it('"subir el límite" (intento propuesto sin cotización, venía de excepción): también paga al primer Confirmar', async () => {
    const { e, deps, token } = await montar({ estado: 'propuesto', topeLlave: 200_000 });
    expect((await confirmarEnlace(token, deps)).estado).toBe('pagado');
    expect(e.pagosEjecutados).toHaveLength(1);
  });

  it('dos Confirmar a la vez sobre el mismo enlace: un solo pago', async () => {
    const { e, deps, token } = await montar({ estado: 'aprobado_excepcion' });
    const r = await Promise.all([confirmarEnlace(token, deps), confirmarEnlace(token, deps)]);
    expect(r.map((x) => x.estado).sort()).toEqual(['error', 'pagado']);
    expect(e.pagosEjecutados).toHaveLength(1);
  });
});
