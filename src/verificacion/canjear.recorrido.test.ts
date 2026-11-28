/**
 * S-167: recorrido del canje con el `confirmarPago` REAL, la base en memoria y
 * el gateway simulado de Belo de la batería (`src/seguridad/dobles.ts`), con un
 * doble de Telegram que guarda chat y mensaje. Comprueba lo que ve la persona:
 * la recotización y el comprobante reemplazan el mensaje del enlace.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Boton } from '@/telegram/cliente';
import type { DepsBot } from '@/telegram/contexto';

vi.mock('server-only', () => ({}));

const { AHORA, CHAT_ID, DUENO_ID, LLAVE_ID, crearEntorno } = await import('@/seguridad/dobles');
const { confirmarEnlace, consultarEnlace } = await import('./canjear');
const { crearEnlace } = await import('./tokens');
const { comprobante, mensajeCupoRestante } = await import('@/telegram/plantillas/pago');

const INTENTO = '88888888-8888-4888-8888-888888888888';
const MENSAJE_ENLACE = 500;

interface Llamada {
  tipo: 'enviar' | 'editar';
  chatId: number;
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

async function montar() {
  const sinIa = { interpretar: async () => null, compararConQr: async () => null } as never;
  const e = crearEntorno(sinIa, { chat: 'con_llave' });
  e.db.sembrar('espacios', { dueno_id: DUENO_ID, expira_en: new Date(AHORA.getTime() + 3_600_000).toISOString() });
  e.db.sembrar('intentos_pago', {
    id: INTENTO,
    dueno_id: DUENO_ID,
    llave_id: LLAVE_ID,
    qr: {},
    comercio_llave: 'SEG0000011',
    comercio_nombre: 'TIENDA DON JOSE',
    comercio_ciudad: 'PEREIRA',
    mcc: '5411',
    categoria: 'mercado',
    monto_cop: 35_000,
    qr_trxid: null,
    decision: { tipo: 'permitido', avisos: [] },
    swap_id: null, // sin cotización: el primer toque recotiza
    estado: 'propuesto',
    texto_persona: null,
    telegram_message_id: 10,
    creado_en: AHORA.toISOString(),
  });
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
    async enviar(chatId, texto, botones) {
      llamadas.push({ tipo: 'enviar', chatId, messageId: null, texto, botones });
      return { messageId: siguiente++ };
    },
    async editar(chatId, messageId, texto, botones) {
      llamadas.push({ tipo: 'editar', chatId, messageId, texto, botones });
      return true;
    },
    async responderCallback() {
      return true;
    },
  };
  const deps = { ...e.deps, telegram };
  return { e, deps, token, llamadas };
}

describe('canje con confirmarPago real', () => {
  it('recotiza editando el mensaje del enlace, el segundo toque paga una vez, y reabrir da ya_pagado', async () => {
    const { e, deps, token, llamadas } = await montar();
    expect((await consultarEnlace(token, deps)).estado).toBe('listo');

    // 1. Sin cotización vigente: recotiza.
    expect(await confirmarEnlace(token, deps)).toEqual({ estado: 'recotizado', comercio: 'Tienda Don Jose', montoCop: 35_000 });
    expect(e.pagosEjecutados).toHaveLength(0);
    const swap = String(e.db.filas('intentos_pago').find((f) => f.id === INTENTO)?.swap_id);
    const sufijo = swap.slice(0, 8);
    expect(llamadas).toHaveLength(1);
    const reco = llamadas[0];
    expect(reco).toMatchObject({ tipo: 'editar', chatId: CHAT_ID, messageId: MENSAJE_ENLACE });
    expect(reco?.texto).toMatch(/^Comercio: Tienda Don Jose, Pereira \(Mercado\)\nValor: \$35\.000\nActualicé la cotización \(\d{2}:\d{2}:\d{2}\)\. Toca Pagar para confirmar\.$/);
    expect(reco?.botones).toEqual([
      [
        { texto: 'Pagar', datos: `pagar:${INTENTO}:${sufijo}` },
        { texto: 'Cancelar', datos: `cancelar:${INTENTO}` },
      ],
    ]);
    const fila = e.db.filas('verificaciones_pago')[0];
    expect(fila).toMatchObject({ sufijo, usado_en: null, en_uso_hasta: null });

    // 2. El segundo toque en la página paga con el sufijo nuevo.
    expect(await confirmarEnlace(token, deps)).toEqual({ estado: 'pagado', comercio: 'Tienda Don Jose', montoCop: 35_000 });
    expect(e.pagosEjecutados).toHaveLength(1);
    expect(e.db.filas('movimientos').filter((f) => f.monto_cop === 35_000)).toHaveLength(1);
    const [, comp, cupo] = llamadas;
    expect(comp).toMatchObject({ tipo: 'editar', chatId: CHAT_ID, messageId: MENSAJE_ENLACE, botones: undefined });
    const auditado = e.db.filas('auditoria').find((f) => f.evento === 'pago_ejecutado')?.datos as { movimientoId?: string } | undefined;
    const movimientoId = String(auditado?.movimientoId);
    expect(comp?.texto).toBe(comprobante({ montoCop: 35_000, comercioNombre: 'TIENDA DON JOSE', movimientoId }));
    expect(cupo).toMatchObject({ tipo: 'enviar', chatId: CHAT_ID, texto: mensajeCupoRestante(800_000 - 18_000 - 35_000, 800_000, 'mensual') });

    // 3. Reabrir: ya_pagado, sin pago nuevo.
    expect(await confirmarEnlace(token, deps)).toEqual({ estado: 'ya_pagado' });
    expect(await consultarEnlace(token, deps)).toEqual({ estado: 'ya_pagado' });
    expect(e.pagosEjecutados).toHaveLength(1);
  });
});
