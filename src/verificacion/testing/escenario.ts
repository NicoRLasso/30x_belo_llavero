/**
 * Escenario de prueba de la verificación simulada (S-166): base en memoria con
 * un dueño, su llave vinculada a un chat y un intento; Telegram simulado que
 * guarda lo que se envía. Solo para tests (nada de producción lo importa).
 */
import { vi } from 'vitest';
import type { ClienteAdmin } from '@/datos/admin';
import type { Llave } from '@/datos/llaves';
import type { EstadoIntento } from '@/datos/tipos-db';
import { BaseMemoria } from '@/seguridad/dobles';
import type { Boton } from '@/telegram/cliente';
import type { ContextoBot, DepsBot } from '@/telegram/contexto';

export const AHORA = new Date('2026-11-28T15:00:00.000Z');
export const DUENO = '22222222-2222-4222-8222-222222222222';
export const DUENO_B = '33333333-3333-4333-8333-333333333333';
export const LLAVE = '11111111-1111-4111-8111-111111111111';
export const LLAVE_B = '44444444-4444-4444-8444-444444444444';
export const CHAT = 990_000_001;
export const CHAT_B = 990_000_002;
export const INTENTO = '55555555-5555-4555-8555-555555555555';
export const INTENTO_B = '66666666-6666-4666-8666-666666666666';

export function llaveDe(over: Partial<Llave> = {}): Llave {
  return {
    id: LLAVE,
    dueno_id: DUENO,
    nombre: 'Gloria',
    relacion: 'madre',
    ciudad: 'Pereira',
    estado: 'activa',
    telegram_chat_id: CHAT,
    periodo: 'mensual',
    cupo_cop: 800_000,
    tope_pago_cop: 150_000,
    categorias: ['mercado'],
    max_pagos_dia: 5,
    nota_estado: null,
    creado_en: '2026-11-01T00:00:00Z',
    ...over,
  };
}

export function filaIntento(over: { id?: string; dueno_id?: string; llave_id?: string; estado?: EstadoIntento } = {}) {
  return {
    id: INTENTO,
    dueno_id: DUENO,
    llave_id: LLAVE,
    qr: {},
    comercio_llave: 'SEG0000001',
    comercio_nombre: 'TIENDA DON JOSE',
    comercio_ciudad: 'PEREIRA',
    mcc: '5411',
    categoria: 'mercado',
    monto_cop: 35_000,
    qr_trxid: null,
    decision: { tipo: 'permitido', avisos: [] },
    swap_id: '77777777-7777-4777-8777-777777777777',
    estado: 'propuesto' as EstadoIntento,
    texto_persona: null,
    telegram_message_id: 10,
    creado_en: AHORA.toISOString(),
    ...over,
  };
}

export interface Enviado {
  chatId: number;
  texto: string;
  botones: Boton[][] | undefined;
}

export function montarEscenario(opc: { estado?: EstadoIntento; llave?: Partial<Llave>; enviarFalla?: boolean } = {}) {
  const db = new BaseMemoria(() => AHORA);
  db.sembrar('duenos', { id: DUENO, nombre: 'Camilo' });
  db.sembrar('duenos', { id: DUENO_B, nombre: 'Marta' });
  db.sembrar('intentos_pago', filaIntento({ estado: opc.estado ?? 'propuesto' }));
  db.sembrar('intentos_pago', filaIntento({ id: INTENTO_B, dueno_id: DUENO_B, llave_id: LLAVE_B }));
  const enviados: Enviado[] = [];
  let siguiente = 500;
  const telegram = {
    enviar: vi.fn(async (chatId: number, texto: string, botones?: Boton[][]) => {
      enviados.push({ chatId, texto, botones });
      return opc.enviarFalla ? null : { messageId: siguiente++ };
    }),
    editar: vi.fn<(chatId: number, messageId: number, texto: string, botones?: Boton[][]) => Promise<boolean>>(
      async () => true,
    ),
    responderCallback: vi.fn(async () => true),
    quitarTeclado: vi.fn<(chatId: number, messageId: number) => Promise<boolean>>(async () => true),
  };
  const deps: DepsBot = { telegram, ahora: () => AHORA, db: db as unknown as ClienteAdmin };
  const llave = llaveDe(opc.llave);
  const ctxDe = (data: string | null = `pagar:${INTENTO}`): ContextoBot =>
    ({
      chatId: llave.telegram_chat_id ?? CHAT,
      llave,
      mensaje: { message_id: 10 },
      callback: data === null ? null : { id: 'cb', data },
      datosCallback: data === null ? null : data.slice(data.indexOf(':') + 1),
    }) as unknown as ContextoBot;
  return { db, deps, telegram, enviados, llave, ctxDe };
}

export const verificaciones = (db: BaseMemoria) => db.filas('verificaciones_pago');
