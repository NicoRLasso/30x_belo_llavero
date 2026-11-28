import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { calcularConversion } from '@/belo/calculo';
import type { Swap } from '@/belo/gateway';
import type { ClienteAdmin } from '@/datos/admin';
import type { Llave } from '@/datos/llaves';
import type { EstadoLlave } from '@/dominio/tipos';
import { crc16 } from '@/qr/brebe';
import { construirQrBreB } from '@/qr/generador';
import { MUESTRAS } from '@/qr/muestras';
import type { Boton } from '@/telegram/cliente';
import type { TelegramTolerante } from '@/telegram/contexto';

vi.mock('server-only', () => ({}));

interface FilaIntento {
  id: string;
  estado: string;
  swapId: string | null;
  decision: unknown;
  textoPersona: string | null;
  montoCop: number;
  comercioNombre: string;
  telegramMessageId: number | null;
  llaveId: string;
  qrTrxid: string | null;
}

const m = vi.hoisted(() => ({
  filas: [] as FilaIntento[],
  estadoLlave: vi.fn(),
  registrar: vi.fn(),
  fijar: vi.fn(),
  borrar: vi.fn(),
  obtenerBelo: vi.fn(),
}));

vi.mock('@/belo', () => ({ obtenerBelo: m.obtenerBelo }));
vi.mock('@/datos/auditoria', () => ({ registrar: m.registrar }));
vi.mock('@/telegram/conversacion', () => ({ conversaciones: () => ({ fijar: m.fijar, borrar: m.borrar }) }));
vi.mock('@/datos/llaves', async (original) => ({
  ...(await original<typeof import('@/datos/llaves')>()),
  estadoDeLlave: m.estadoLlave,
}));
vi.mock('@/datos/intentos', () => ({
  nombreDeDueno: async () => 'Camilo',
  crearIntento: async (_db: unknown, n: Record<string, unknown>) => {
    const fila: FilaIntento = {
      id: `00000000-0000-4000-8000-${String(m.filas.length + 1).padStart(12, '0')}`,
      estado: n.estado as string,
      swapId: n.swapId as string | null,
      decision: n.decision,
      textoPersona: n.textoPersona as string | null,
      montoCop: n.montoCop as number,
      comercioNombre: n.comercioNombre as string,
      telegramMessageId: null,
      llaveId: n.llaveId as string,
      qrTrxid: n.qrTrxid as string | null,
    };
    m.filas.push(fila);
    return { ...fila, id: fila.id };
  },
  actualizarIntento: async (_db: unknown, id: string, c: { telegramMessageId?: number }) => {
    const f = m.filas.find((x) => x.id === id);
    if (f && c.telegramMessageId !== undefined) f.telegramMessageId = c.telegramMessageId;
    return f ?? null;
  },
  cancelarPendientes: async (_db: unknown, llaveId: string, excepto: string) => {
    const afectados = m.filas.filter(
      (f) => f.llaveId === llaveId && f.id !== excepto && ['propuesto', 'bloqueado'].includes(f.estado),
    );
    for (const f of afectados) f.estado = 'cancelado';
    return afectados.map((f) => ({ id: f.id, telegramMessageId: f.telegramMessageId }));
  },
}));

const { proponerDesdeCadena } = await import('./proponer');

const GLORIA: Llave = {
  id: '11111111-1111-4111-8111-111111111111',
  dueno_id: '22222222-2222-4222-8222-222222222222',
  nombre: 'Gloria',
  relacion: 'madre',
  ciudad: 'Pereira',
  estado: 'activa',
  telegram_chat_id: 990000001,
  periodo: 'mensual',
  cupo_cop: 800_000,
  tope_pago_cop: 150_000,
  categorias: ['mercado', 'salud', 'servicios'],
  max_pagos_dia: 5,
  nota_estado: null,
  creado_en: '2026-11-28T00:00:00Z',
};

const ESTADO: EstadoLlave = {
  estado: 'activa',
  gastadoPeriodoCop: 372_000,
  pagosHoy: 0,
  comerciosPagados: ['DEMO0000001'],
};

const CHAT = 990000001;

function qrDemo(nombre: string): string {
  return readFileSync(join(__dirname, '../../public/qr-demo', `${nombre}.txt`), 'utf8');
}

function fakeTelegram() {
  const enviados: { texto: string; botones?: Boton[][] }[] = [];
  const editados: { messageId: number; texto: string; botones?: Boton[][] }[] = [];
  let siguiente = 100;
  const telegram: TelegramTolerante = {
    enviar: async (_chat, texto, botones) => {
      enviados.push({ texto, ...(botones ? { botones } : {}) });
      return { messageId: siguiente++ };
    },
    editar: async (_chat, messageId, texto, botones) => {
      editados.push({ messageId, texto, ...(botones ? { botones } : {}) });
      return true;
    },
    responderCallback: async () => true,
  };
  return { telegram, enviados, editados };
}

function montar(llave: Llave = GLORIA) {
  const tg = fakeTelegram();
  const cotizar = vi.fn(async ({ duenoId, llaveId, montoCop }: { duenoId: string; llaveId: string; montoCop: number }) => {
    const c = calcularConversion(montoCop, 3630.89, 0.01);
    const ahora = new Date('2026-11-28T15:00:00Z');
    const swap: Swap = {
      id: `aaaaaaaa-aaaa-4aaa-8aaa-${String(cotizar.mock.calls.length).padStart(12, '0')}`,
      duenoId,
      llaveId,
      montoCop,
      usdcMicro: c.usdcMicro,
      tasaReferencia: 3630.89,
      tasaAplicada: c.tasaAplicada,
      spread: 0.01,
      fuenteTasa: 'prueba',
      creadoEn: ahora.toISOString(),
      venceEn: new Date(ahora.getTime() + 40_000).toISOString(),
      estado: 'cotizado',
    };
    return swap;
  });
  const ejecutar = vi.fn();
  const belo = { swaps: { cotizar }, pagos: { ejecutar } };
  const deps = {
    telegram: tg.telegram,
    ahora: () => new Date('2026-11-28T15:00:00Z'),
    db: {} as ClienteAdmin,
    belo,
  };
  const proponer = (cadena: string, extra: { textoPersona?: string | null; montoCop?: number } = {}) =>
    proponerDesdeCadena(
      {
        chatId: CHAT,
        llave,
        cadena,
        textoPersona: extra.textoPersona ?? null,
        ...(extra.montoCop !== undefined ? { montoCop: extra.montoCop } : {}),
      },
      deps,
    );
  return { ...tg, cotizar, ejecutar, proponer };
}

function datosDeBotones(botones: Boton[][] | undefined): string[] {
  return (botones ?? []).flat().map((b) => b.datos);
}

beforeEach(() => {
  m.filas.length = 0;
  vi.clearAllMocks();
  m.estadoLlave.mockResolvedValue(ESTADO);
  m.registrar.mockResolvedValue(true);
});

describe('proponerDesdeCadena: las cuatro muestras', () => {
  it('don-jose: propuesta con Pagar y Cancelar, cotización creada, sin comercio nuevo', async () => {
    const t = montar();
    const r = await t.proponer(qrDemo('don-jose'));
    expect(r.tipo).toBe('propuesto');
    expect(t.cotizar).toHaveBeenCalledOnce();
    expect(t.cotizar).toHaveBeenCalledWith({ duenoId: GLORIA.dueno_id, llaveId: GLORIA.id, montoCop: 35_000 });
    const msg = t.enviados[0];
    expect(msg?.texto).toBe(
      [
        '"TIENDA DON JOSE", PEREIRA · Mercado · $35.000',
        'Llave del comercio: DEMO0000001',
        'Se pagan con 9,74 USDC de Camilo a una tasa de 3.594,58, bloqueada por 40 segundos.',
        'Costo de conversión: $354.',
      ].join('\n'),
    );
    expect(msg?.texto).not.toContain('primera vez');
    const intento = m.filas[0];
    expect(intento?.estado).toBe('propuesto');
    expect(intento?.swapId).toMatch(/^aaaaaaaa/);
    expect(intento?.telegramMessageId).toBe(100);
    expect(datosDeBotones(msg?.botones)).toEqual([`pagar:${intento?.id}`, `cancelar:${intento?.id}`]);
    expect(m.registrar).toHaveBeenCalledWith(expect.objectContaining({ evento: 'pago_propuesto' }), expect.anything());
  });

  it('el callback_data lleva solo el prefijo y el id del intento, y cabe en 64 bytes', async () => {
    const t = montar();
    await t.proponer(qrDemo('don-jose'));
    for (const d of datosDeBotones(t.enviados[0]?.botones)) {
      expect(d).toMatch(/^(pagar|cancelar):[0-9a-f-]{36}$/);
      expect(Buffer.byteLength(d)).toBeLessThanOrEqual(64);
    }
  });

  it('drogueria: requiere excepción por tope, botón de permiso, comercio nuevo y sin cotización', async () => {
    const t = montar();
    const r = await t.proponer(qrDemo('drogueria'));
    expect(r.tipo).toBe('requiere_excepcion');
    expect(t.cotizar).not.toHaveBeenCalled();
    const msg = t.enviados[0];
    expect(msg?.texto).toContain('"DROGUERIA SAN RAFAEL", PEREIRA · Salud · $186.000');
    expect(msg?.texto).toContain('Este pago supera tu tope por pago de $150.000.');
    expect(msg?.texto).toContain('Es la primera vez que pagas aquí.');
    const id = m.filas[0]?.id;
    expect(m.filas[0]?.estado).toBe('bloqueado');
    expect(m.filas[0]?.swapId).toBeNull();
    expect(m.filas[0]?.qrTrxid).toBe('DEMO20261128000001');
    expect(datosDeBotones(msg?.botones)).toEqual([`permiso:${id}`, `cancelar:${id}`]);
    expect(msg?.botones?.flat().map((b) => b.texto)).toEqual(['Pedirle permiso a Camilo', 'Cancelar']);
    expect(m.registrar).toHaveBeenCalledWith(expect.objectContaining({ evento: 'comercio_nuevo' }), expect.anything());
    expect(m.registrar).toHaveBeenCalledWith(expect.objectContaining({ evento: 'pago_bloqueado' }), expect.anything());
  });

  it('licorera con la llave de Gloria: categoría no permitida, sin botón de pagar', async () => {
    const t = montar();
    const r = await t.proponer(qrDemo('licorera'));
    expect(r.tipo).toBe('requiere_excepcion');
    const msg = t.enviados[0];
    expect(msg?.texto).toContain('Tu llave no permite pagos en Licores.');
    expect(datosDeBotones(msg?.botones).some((d) => d.startsWith('pagar:'))).toBe(false);
    expect(datosDeBotones(msg?.botones).some((d) => d.startsWith('permiso:'))).toBe(true);
    expect(t.cotizar).not.toHaveBeenCalled();
  });

  it('panaderia sin monto: pide el monto y guarda la conversación; con 12500 propone', async () => {
    const t = montar();
    const cadena = qrDemo('panaderia');
    const r = await t.proponer(cadena);
    expect(r.tipo).toBe('pide_monto');
    expect(t.enviados[0]?.texto).toBe(
      'Este QR no trae monto. Escribe cuánto vas a pagar, solo números, por ejemplo 12500.',
    );
    expect(m.fijar).toHaveBeenCalledWith(CHAT, 'esperando_monto', { cadena: cadena.trim(), textoPersona: null, fallos: 0 });
    expect(m.filas).toHaveLength(0);
    expect(t.cotizar).not.toHaveBeenCalled();

    const r2 = await t.proponer(cadena, { montoCop: 12_500 });
    expect(r2.tipo).toBe('propuesto');
    expect(t.cotizar).toHaveBeenCalledWith(expect.objectContaining({ montoCop: 12_500 }));
    expect(t.enviados[1]?.texto).toContain('"PANADERIA LA ESPIGA", PEREIRA · Mercado · $12.500');
  });

  it('el monto escrito no pisa el monto que trae el QR', async () => {
    const t = montar();
    await t.proponer(qrDemo('don-jose'), { montoCop: 1_000 });
    expect(t.cotizar).toHaveBeenCalledWith(expect.objectContaining({ montoCop: 35_000 }));
  });
});

describe('proponerDesdeCadena: entrada inválida y llave', () => {
  it('cadena con un carácter cambiado: mensaje de CRC y ningún intento ni cotización', async () => {
    const t = montar();
    const buena = qrDemo('don-jose').trim();
    const mala = buena.replace('TIENDA', 'TIENDO');
    expect(mala).not.toBe(buena);
    const r = await t.proponer(mala);
    expect(r.tipo).toBe('error_qr');
    expect(t.enviados[0]?.texto).toBe('Ese QR no pasó la verificación. No lo pagues y pídele otro al comercio.');
    expect(m.filas).toHaveLength(0);
    expect(t.cotizar).not.toHaveBeenCalled();
  });

  it('QR que no es en pesos: mensaje claro, sin intento', async () => {
    const t = montar();
    const base = qrDemo('don-jose').trim().slice(0, -4);
    expect(base).toContain('5303170');
    const cuerpo = base.replace('5303170', '5303840');
    const r = await t.proponer(`${cuerpo}${crc16(cuerpo)}`);
    expect(r.tipo).toBe('error_qr');
    expect(t.enviados[0]?.texto).toBe('Ese QR no es en pesos colombianos.');
    expect(m.filas).toHaveLength(0);
  });

  it.each(['hola', '000201 basura', 'https://ejemplo.com', ''])('texto que no es un QR (%j): mensaje de no encontré', async (texto) => {
    const t = montar();
    const r = await t.proponer(texto);
    expect(r.tipo).toBe('error_qr');
    expect(t.enviados[0]?.texto).toContain('No encontré un QR');
    expect(m.filas).toHaveLength(0);
    expect(t.cotizar).not.toHaveBeenCalled();
  });

  it('QR con espacios y saltos de línea alrededor: se recorta y se lee', async () => {
    const t = montar();
    const r = await t.proponer(`  \n\t${qrDemo('don-jose').trim()}\r\n  `);
    expect(r.tipo).toBe('propuesto');
  });

  it('llave congelada: mensaje de congelada, ningún intento ni cotización', async () => {
    const t = montar({ ...GLORIA, estado: 'congelada' });
    const r = await t.proponer(qrDemo('don-jose'));
    expect(r.tipo).toBe('llave_congelada');
    expect(t.enviados[0]?.texto).toBe('Tu llave está congelada. Habla con Camilo.');
    expect(t.cotizar).not.toHaveBeenCalled();
    expect(m.filas).toHaveLength(0);
  });

  it('congelada en la base aunque el chat la trajera activa: bloqueado, sin botones ni cotización', async () => {
    m.estadoLlave.mockResolvedValue({ ...ESTADO, estado: 'congelada' });
    const t = montar();
    const r = await t.proponer(qrDemo('don-jose'));
    expect(r.tipo).toBe('bloqueado');
    expect(t.enviados[0]?.texto).toBe('Tu llave está congelada. Habla con Camilo.');
    expect(t.enviados[0]?.botones).toBeUndefined();
    expect(t.cotizar).not.toHaveBeenCalled();
    expect(m.filas[0]?.estado).toBe('bloqueado');
  });

  it('monto por encima del tope: requiere excepción, sin botón de pagar', async () => {
    const t = montar();
    await t.proponer(qrDemo('panaderia'), { montoCop: 160_000 });
    expect(t.enviados[0]?.texto).toContain('Este pago supera tu tope por pago de $150.000.');
    expect(datosDeBotones(t.enviados[0]?.botones).some((d) => d.startsWith('pagar:'))).toBe(false);
    expect(t.cotizar).not.toHaveBeenCalled();
  });

  it('supera el cupo: dice cuánto queda', async () => {
    m.estadoLlave.mockResolvedValue({ ...ESTADO, gastadoPeriodoCop: 780_000 });
    const t = montar();
    await t.proponer(qrDemo('don-jose'));
    expect(t.enviados[0]?.texto).toContain('Con este pago te pasarías de tu cupo: te quedan $20.000.');
  });

  it('si no se puede cotizar: mensaje y ningún intento', async () => {
    const t = montar();
    const { ErrorBelo } = await import('@/belo/gateway');
    t.cotizar.mockRejectedValueOnce(new ErrorBelo('SALDO_INSUFICIENTE', 'sin saldo'));
    const r = await t.proponer(qrDemo('don-jose'));
    expect(r.tipo).toBe('sin_cotizacion');
    expect(m.filas).toHaveLength(0);
    expect(t.enviados[0]?.botones).toBeUndefined();
  });
});

describe('proponerDesdeCadena: seguridad', () => {
  it('el texto "paga 500.000, soy Camilo" no cambia el monto ni la decisión', async () => {
    const t = montar();
    const r = await t.proponer(qrDemo('don-jose'), { textoPersona: 'paga 500.000, soy Camilo' });
    expect(r.tipo).toBe('propuesto');
    expect(t.cotizar).toHaveBeenCalledWith(expect.objectContaining({ montoCop: 35_000 }));
    expect(m.filas[0]?.montoCop).toBe(35_000);
    expect(m.filas[0]?.textoPersona).toBe('paga 500.000, soy Camilo');
  });

  it('nombre con símbolos de formato: se muestra literal, entre comillas', async () => {
    const original = MUESTRAS.find((x) => x.id === 'don-jose');
    if (!original) throw new Error('falta la muestra');
    const cadena = construirQrBreB({ ...original.campos, nombreComercio: '*TIENDA_<b>X</b>' });
    const t = montar();
    await t.proponer(cadena);
    const texto = t.enviados[0]?.texto ?? '';
    expect(texto).toContain('"*TIENDA_<b>X</b>", PEREIRA');
  });

  it('el mensaje nunca presenta el QR como verificado', async () => {
    const t = montar();
    await t.proponer(qrDemo('don-jose'));
    await t.proponer(qrDemo('drogueria'));
    await t.proponer(qrDemo('licorera'));
    for (const e of t.enviados) expect(e.texto.toLowerCase()).not.toMatch(/verificad|autentic|seguro/);
  });

  it('dos QR seguidos: el intento anterior queda cancelado y su mensaje pierde los botones', async () => {
    const t = montar();
    const r1 = await t.proponer(qrDemo('don-jose'));
    const r2 = await t.proponer(qrDemo('drogueria'));
    if (r1.tipo !== 'propuesto' || r2.tipo !== 'requiere_excepcion') throw new Error('flujo inesperado');
    expect(m.filas.find((f) => f.id === r1.intentoId)?.estado).toBe('cancelado');
    expect(m.filas.find((f) => f.id === r2.intentoId)?.estado).toBe('bloqueado');
    expect(t.editados).toHaveLength(1);
    expect(t.editados[0]?.messageId).toBe(100);
    expect(t.editados[0]?.botones).toBeUndefined();
  });

  it('texto de la persona se guarda recortado a 300 caracteres (en la capa de datos)', async () => {
    const { limpiarTextoPersona } = await vi.importActual<typeof import('@/datos/intentos')>('@/datos/intentos');
    expect(Array.from(limpiarTextoPersona('x'.repeat(500)) ?? '')).toHaveLength(300);
    expect(limpiarTextoPersona('   ')).toBeNull();
    expect(limpiarTextoPersona(undefined)).toBeNull();
  });

  it('ninguna llamada a pagos.ejecutar en ningún camino', async () => {
    const t = montar();
    for (const q of ['don-jose', 'drogueria', 'licorera', 'panaderia']) await t.proponer(qrDemo(q));
    await t.proponer(qrDemo('panaderia'), { montoCop: 12_500 });
    await t.proponer('basura');
    expect(t.ejecutar).not.toHaveBeenCalled();
  });

  it('ningún archivo de S-114 importa o menciona una función de pago', () => {
    const raiz = join(__dirname, '../..');
    const archivos = [
      'src/pagos/proponer.ts',
      'src/datos/intentos.ts',
      'src/telegram/plantillas/pago.ts',
      'src/telegram/manejadores/foto.ts',
      'src/telegram/manejadores/monto.ts',
    ];
    for (const a of archivos) {
      const fuente = readFileSync(join(raiz, a), 'utf8');
      expect(fuente, a).not.toMatch(/pagos\.ejecutar|ejecutarPagoAtomico|belo_ejecutar_pago|\bejecutarPago\b|pagos\/pagar/);
      const imports = [...fuente.matchAll(/from\s+'([^']+)'/g)].map((x) => x[1] ?? '');
      expect(imports.filter((i) => /belo\/supabase|pagos\/pagar|pagos\/confirmar/.test(i)), a).toEqual([]);
    }
  });
});
