/**
 * Fix S-167 (revisión de seguridad, disponibilidad): si algo lanza durante el
 * reintento de la primera cotización de un pago de excepción, el aviso "Toca
 * Pagar" retenido se entrega UNA vez, la reserva queda libre, la página recibe
 * `error` y el siguiente Confirmar con el mismo enlace paga con la cotización
 * vigente (su sufijo quedó guardado en el enlace). Con el `confirmarPago` REAL,
 * la base en memoria y el gateway simulado; solo se inyectan los fallos.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Boton } from '@/telegram/cliente';
import type { DepsBot } from '@/telegram/contexto';

vi.mock('server-only', () => ({}));

const f = vi.hoisted(() => ({
  llamadas: 0,
  /** Número de llamada a `confirmarPago` que lanza en vez de ejecutarse (0 = ninguna). */
  lanzarEnLlamada: 0,
  /** Si es `true`, la próxima lectura del intento tras `confirmarPago` lanza (una vez). */
  fallarLecturaTrasPrimera: false,
  lecturaArmada: false,
}));

vi.mock('@/pagos/confirmar', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/pagos/confirmar')>();
  return {
    ...real,
    confirmarPago: async (...args: Parameters<typeof real.confirmarPago>) => {
      f.llamadas++;
      if (f.llamadas === f.lanzarEnLlamada) throw new Error('fallo inyectado');
      await real.confirmarPago(...args);
      if (f.llamadas === 1 && f.fallarLecturaTrasPrimera) f.lecturaArmada = true;
    },
  };
});

vi.mock('@/datos/intentos', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/datos/intentos')>();
  return {
    ...real,
    intentoPorId: async (...args: Parameters<typeof real.intentoPorId>) => {
      if (f.lecturaArmada) {
        f.lecturaArmada = false;
        f.fallarLecturaTrasPrimera = false;
        throw new Error('lectura inyectada');
      }
      return real.intentoPorId(...args);
    },
  };
});

const { AHORA, CHAT_ID, DUENO_ID, LLAVE_ID, crearEntorno } = await import('@/seguridad/dobles');
const { confirmarEnlace } = await import('./canjear');
const { crearEnlace } = await import('./tokens');

const INTENTO = '99999999-9999-4999-8999-999999999992';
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
  f.llamadas = 0;
  f.lanzarEnLlamada = 0;
  f.fallarLecturaTrasPrimera = false;
  f.lecturaArmada = false;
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
    comercio_llave: 'SEG0000021',
    comercio_nombre: 'DROGUERIA SAN RAFAEL',
    comercio_ciudad: 'PEREIRA',
    mcc: '5912',
    categoria: 'salud',
    monto_cop: MONTO,
    qr_trxid: null,
    decision: { tipo: 'requiere_excepcion', motivos: ['supera_tope'], avisos: [], cupoRestanteCop: 782_000 },
    swap_id: null,
    estado: 'aprobado_excepcion',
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
  const enlace = () => e.db.filas('verificaciones_pago').find((x) => x.id === id);
  const intento = () => e.db.filas('intentos_pago').find((x) => x.id === INTENTO);
  return { e, deps, token, llamadas, enlace, intento };
}

const conPagar = (l: Llamada): boolean => (l.botones ?? []).flat().some((b) => b.datos?.startsWith('pagar:') === true);

describe('el reintento de la primera cotización falla a mitad', () => {
  it('(a) la lectura del intento lanza tras la primera llamada: aviso entregado una vez, reserva libre, error; el segundo Confirmar paga', async () => {
    const { e, deps, token, llamadas, enlace, intento } = await montar();
    f.fallarLecturaTrasPrimera = true;

    expect(await confirmarEnlace(token, deps)).toEqual({ estado: 'error' });
    expect(e.pagosEjecutados).toHaveLength(0);
    const avisos = llamadas.filter(conPagar);
    expect(avisos).toHaveLength(1);
    expect(avisos[0]?.texto).toContain('Actualicé la cotización');
    const swap = intento()?.swap_id;
    expect(typeof swap).toBe('string');
    expect(enlace()).toMatchObject({ en_uso_hasta: null, usado_en: null, sufijo: String(swap).slice(0, 8) });

    expect((await confirmarEnlace(token, deps)).estado).toBe('pagado');
    expect(e.pagosEjecutados).toHaveLength(1);
    expect(intento()?.estado).toBe('pagado');
    expect(intento()?.swap_id).toBe(swap); // pagó con la cotización vigente
    expect(llamadas.filter(conPagar)).toHaveLength(1); // el aviso no se repite
  });

  it('(b) confirmarPago lanza en la segunda llamada: aviso entregado una vez, reserva libre, error; el segundo Confirmar paga', async () => {
    const { e, deps, token, llamadas, enlace, intento } = await montar();
    f.lanzarEnLlamada = 2;

    expect(await confirmarEnlace(token, deps)).toEqual({ estado: 'error' });
    expect(f.llamadas).toBe(2);
    expect(e.pagosEjecutados).toHaveLength(0);
    expect(llamadas.filter(conPagar)).toHaveLength(1);
    const swap = intento()?.swap_id;
    expect(enlace()).toMatchObject({ en_uso_hasta: null, usado_en: null, sufijo: String(swap).slice(0, 8) });

    expect((await confirmarEnlace(token, deps)).estado).toBe('pagado');
    expect(e.pagosEjecutados).toHaveLength(1);
    expect(intento()?.swap_id).toBe(swap);
    expect(llamadas.filter(conPagar)).toHaveLength(1);
  });

  it('(c) camino feliz: nada retenido se entrega y hay un solo pago', async () => {
    const { e, deps, token, llamadas } = await montar();

    expect((await confirmarEnlace(token, deps)).estado).toBe('pagado');
    expect(f.llamadas).toBe(2);
    expect(e.pagosEjecutados).toHaveLength(1);
    expect(llamadas.some(conPagar)).toBe(false);
    expect(llamadas.some((l) => l.texto.includes('Actualicé la cotización'))).toBe(false);
  });
});
