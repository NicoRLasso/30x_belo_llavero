/**
 * S-145: barrido de esperas con reloj simulado y una base en memoria que
 * ejecuta cada consulta de forma atómica (como una sentencia de Postgres), así
 * que los reclamos condicionales se comportan como en la base real. Telegram es
 * un doble: ningún mensaje sale a un chat real.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClienteAdmin } from '@/datos/admin';

vi.mock('server-only', () => ({}));
// Garantía 3: el barrido nunca llega a la confirmación de pagos ni a Belo.
const espias = vi.hoisted(() => ({ confirmar: vi.fn(), cancelar: vi.fn(), belo: vi.fn() }));
vi.mock('@/pagos/confirmar', () => ({ confirmarPago: espias.confirmar, cancelarIntento: espias.cancelar }));
vi.mock('@/belo', () => ({ obtenerBelo: espias.belo }));

const { accionDe, barrerEsperas, CIERRE_S, debeAvisarDueno, ESPERA_DUENO_S, MAX_EDAD_AVISO_S, MAX_ESPERAS_POR_BARRIDO, PRESUPUESTO_MS, RECORDATORIO_S } =
  await import('./barrido');
const { VIGENCIA_MINUTOS } = await import('@/telegram/conversacion');
const T = await import('@/telegram/plantillas/esperas');

// --- Base en memoria -----------------------------------------------------------

type Fila = Record<string, unknown>;

function comparar(a: unknown, b: unknown): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  const fa = Date.parse(String(a));
  const fb = Date.parse(String(b));
  if (!Number.isNaN(fa) && !Number.isNaN(fb) && /\d{4}-\d{2}-\d{2}T/.test(String(a))) return fa - fb;
  return String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0;
}

function igual(a: unknown, b: unknown): boolean {
  if (typeof a === 'string' && typeof b === 'string' && /\d{4}-\d{2}-\d{2}T/.test(a)) return comparar(a, b) === 0;
  return a === b;
}

class Base {
  tablas: Record<string, Fila[]> = {};
  escrituras: { tabla: string; op: string }[] = [];
  rpc = vi.fn(() => {
    throw new Error('el barrido no debe llamar funciones SQL');
  });
  from(tabla: string): Consulta {
    return new Consulta(this, tabla);
  }
  filas(tabla: string): Fila[] {
    return (this.tablas[tabla] ??= []);
  }
  sembrar(tabla: string, fila: Fila): Fila {
    this.filas(tabla).push(fila);
    return fila;
  }
}

class Consulta implements PromiseLike<{ data: unknown; error: null }> {
  private modo: 'select' | 'update' | 'delete' | 'insert' = 'select';
  private filtros: ((f: Fila) => boolean)[] = [];
  private valores: Fila = {};
  private devuelve = false;
  private unica = false;
  private orden: { col: string; asc: boolean } | null = null;
  private tope: number | null = null;
  constructor(
    private readonly base: Base,
    private readonly tabla: string,
  ) {}
  select(): this {
    this.devuelve = true;
    return this;
  }
  insert(v: Fila): this {
    this.modo = 'insert';
    this.valores = v;
    return this;
  }
  update(v: Fila): this {
    this.modo = 'update';
    this.valores = v;
    return this;
  }
  delete(): this {
    this.modo = 'delete';
    return this;
  }
  eq(c: string, v: unknown): this {
    this.filtros.push((f) => igual(f[c], v));
    return this;
  }
  in(c: string, vs: readonly unknown[]): this {
    this.filtros.push((f) => vs.some((v) => igual(f[c], v)));
    return this;
  }
  is(c: string, v: null): this {
    this.filtros.push((f) => (f[c] ?? null) === v);
    return this;
  }
  not(c: string, op: 'is', v: null): this {
    this.filtros.push((f) => (f[c] ?? null) !== v);
    return this;
  }
  gte(c: string, v: unknown): this {
    this.filtros.push((f) => f[c] !== null && f[c] !== undefined && comparar(f[c], v) >= 0);
    return this;
  }
  lte(c: string, v: unknown): this {
    this.filtros.push((f) => f[c] !== null && f[c] !== undefined && comparar(f[c], v) <= 0);
    return this;
  }
  gt(c: string, v: unknown): this {
    this.filtros.push((f) => f[c] !== null && f[c] !== undefined && comparar(f[c], v) > 0);
    return this;
  }
  order(col: string, o?: { ascending?: boolean }): this {
    this.orden = { col, asc: o?.ascending ?? true };
    return this;
  }
  limit(n: number): this {
    this.tope = n;
    return this;
  }
  maybeSingle(): this {
    this.unica = true;
    return this;
  }
  private ejecutar(): { data: unknown; error: null } {
    const tabla = this.base.filas(this.tabla);
    if (this.modo === 'insert') {
      this.base.escrituras.push({ tabla: this.tabla, op: 'insert' });
      tabla.push({ id: crypto.randomUUID(), creado_en: new Date().toISOString(), ...this.valores });
      return { data: null, error: null };
    }
    const coinciden = tabla.filter((f) => this.filtros.every((p) => p(f)));
    if (this.modo === 'update') {
      this.base.escrituras.push({ tabla: this.tabla, op: 'update' });
      for (const f of coinciden) Object.assign(f, this.valores);
    } else if (this.modo === 'delete') {
      this.base.escrituras.push({ tabla: this.tabla, op: 'delete' });
      this.base.tablas[this.tabla] = tabla.filter((f) => !coinciden.includes(f));
    }
    let filas = [...coinciden];
    if (this.orden) {
      const { col, asc } = this.orden;
      filas.sort((a, b) => comparar(a[col], b[col]) * (asc ? 1 : -1));
    }
    if (this.tope !== null) filas = filas.slice(0, this.tope);
    if (this.unica) return { data: filas[0] ? { ...filas[0] } : null, error: null };
    return { data: this.devuelve || this.modo === 'select' ? filas.map((f) => ({ ...f })) : null, error: null };
  }
  then<R1, R2 = never>(
    ok?: ((v: { data: unknown; error: null }) => R1 | PromiseLike<R1>) | null,
    mal?: ((e: unknown) => R2 | PromiseLike<R2>) | null,
  ): PromiseLike<R1 | R2> {
    return Promise.resolve()
      .then(() => this.ejecutar())
      .then(ok, mal);
  }
}

// --- Escenario -------------------------------------------------------------------

const T0 = new Date('2026-11-28T15:00:00.000Z');
const DUENO = '22222222-2222-4222-8222-222222222222';
const LLAVE = '11111111-1111-4111-8111-111111111111';
const CHAT = 990_000_001;
const MSG = 4242;

interface Enviado {
  chat: number;
  texto: string;
}

let base: Base;
let enviados: Enviado[];
let editados: (Enviado & { id: number })[];
let ahora: Date;
let telegramFalla: boolean;

const en = (s: number): Date => new Date(T0.getTime() + s * 1000);
const deps = () => ({
  db: base as unknown as ClienteAdmin,
  telegram: {
    enviar: vi.fn(async (chat: number, texto: string) => {
      enviados.push({ chat, texto });
      return telegramFalla ? null : { messageId: 9000 + enviados.length };
    }),
    editar: vi.fn(async (chat: number, id: number, texto: string) => {
      editados.push({ chat, id, texto });
      return !telegramFalla;
    }),
  },
  ahora: () => ahora,
  log: () => undefined,
});
const barrer = (s: number, limite?: number) => {
  ahora = en(s);
  return barrerEsperas(deps(), limite === undefined ? {} : { limite });
};
const auditorias = (evento: string) => base.filas('auditoria').filter((a) => a.evento === evento);

function sembrarEspacio(dueno = DUENO, llave = LLAVE, chat: number | null = CHAT, expiraS = 86_400): void {
  base.sembrar('espacios', { dueno_id: dueno, expira_en: en(expiraS).toISOString() });
  base.sembrar('duenos', { id: dueno, nombre: 'Camilo' });
  base.sembrar('llaves', { id: llave, dueno_id: dueno, telegram_chat_id: chat, estado: 'activa' });
}

function intento(p: Partial<Fila> = {}): Fila {
  return base.sembrar('intentos_pago', {
    id: crypto.randomUUID(),
    dueno_id: DUENO,
    llave_id: LLAVE,
    qr: {},
    comercio_llave: '@tienda-don-jose',
    comercio_nombre: 'TIENDA DON JOSE',
    comercio_ciudad: 'Pereira',
    mcc: '5411',
    categoria: 'mercado',
    monto_cop: 35_000,
    qr_trxid: null,
    decision: { tipo: 'permitido', avisos: [] },
    swap_id: null,
    estado: 'propuesto',
    texto_persona: null,
    telegram_message_id: MSG,
    creado_en: T0.toISOString(),
    recordado_en: null,
    cerrado_por_espera_en: null,
    ...p,
  });
}

function conversacion(estado: 'esperando_monto' | 'esperando_motivo', contexto: Fila = {}, chat = CHAT): Fila {
  return base.sembrar('conversaciones', {
    chat_id: chat,
    dueno_id: DUENO,
    estado,
    contexto,
    expira_en: new Date(T0.getTime() + VIGENCIA_MINUTOS * 60_000).toISOString(),
    creado_en: T0.toISOString(),
    recordado_en: null,
  });
}

beforeEach(() => {
  base = new Base();
  enviados = [];
  editados = [];
  ahora = T0;
  telegramFalla = false;
  vi.clearAllMocks();
  sembrarEspacio();
});

// --- Pruebas -----------------------------------------------------------------------

describe('accionDe (función pura)', () => {
  it('tiempos fijos de la spec: 300 y 900 segundos', () => {
    expect(RECORDATORIO_S).toBe(300);
    expect(CIERRE_S).toBe(900);
    expect(MAX_ESPERAS_POR_BARRIDO).toBe(50);
  });

  it('decide por edad y por si ya se recordó; aprobado nunca se cierra', () => {
    expect(accionDe('propuesta', 299, false)).toBeNull();
    expect(accionDe('propuesta', 300, false)).toBe('recordatorio');
    expect(accionDe('propuesta', 899, true)).toBeNull();
    expect(accionDe('propuesta', 900, true)).toBe('cierre');
    expect(accionDe('valor', 901, false)).toBe('cierre');
    expect(accionDe('aprobado', 3000, false)).toBe('recordatorio');
    expect(accionDe('aprobado', 3000, true)).toBeNull();
    expect(accionDe('motivo', Number.NaN, false)).toBeNull();
  });

  it('más de una hora: cierre en silencio y nunca recordatorio; llave congelada: sin recordatorio', () => {
    expect(MAX_EDAD_AVISO_S).toBe(3600);
    expect(accionDe('propuesta', 3601, false)).toBe('cierre_silencioso');
    expect(accionDe('valor', 3601, true)).toBe('cierre_silencioso');
    expect(accionDe('aprobado', 3601, false)).toBeNull();
    expect(accionDe('propuesta', 301, false, true)).toBeNull();
    expect(accionDe('aprobado', 301, false, true)).toBeNull();
    expect(accionDe('propuesta', 901, false, true)).toBe('cierre');
  });

  it('la conversación sigue vigente hasta después del cierre (el barrido corre cada minuto)', () => {
    expect(VIGENCIA_MINUTOS * 60).toBeGreaterThan(CIERRE_S + 120);
  });
});

describe('propuesta con botón Pagar', () => {
  it('299 s nada; 301 s un recordatorio; 899 s solo ese; 901 s cierre; repetir no repite nada', async () => {
    const i = intento();
    expect(await barrer(299)).toEqual({ recordatorios: 0, cierres: 0, avisos: 0 });
    expect(enviados).toEqual([]);

    expect(await barrer(301)).toEqual({ recordatorios: 1, cierres: 0, avisos: 0 });
    expect(enviados).toEqual([
      { chat: CHAT, texto: 'Sigo aquí. Si quieres pagar $35.000 en Tienda Don Jose, toca Pagar. Si no, toca Cancelar.' },
    ]);

    expect(await barrer(899)).toEqual({ recordatorios: 0, cierres: 0, avisos: 0 });
    expect(enviados).toHaveLength(1);

    expect(await barrer(901)).toEqual({ recordatorios: 0, cierres: 1, avisos: 0 });
    expect(enviados[1]).toEqual({ chat: CHAT, texto: T.CIERRE_PAGO });
    expect(T.CIERRE_PAGO).toBe(
      'No recibí respuesta, cancelé este pago. No se movió plata. Cuando quieras, mándame otra vez la foto del QR.',
    );
    expect(editados).toEqual([
      { chat: CHAT, id: MSG, texto: 'Pago cancelado por falta de respuesta. No se movió plata.' },
    ]);
    expect(i.estado).toBe('cancelado');
    expect(i.cerrado_por_espera_en).toBe(en(901).toISOString());

    expect(await barrer(902)).toEqual({ recordatorios: 0, cierres: 0, avisos: 0 });
    expect(await barrer(5000)).toEqual({ recordatorios: 0, cierres: 0, avisos: 0 });
    expect(enviados).toHaveLength(2);
    expect(editados).toHaveLength(1);
    expect(auditorias('espera_recordatorio').map((a) => a.datos)).toEqual([{ tipo: 'propuesta', enviado: true }]);
    expect(auditorias('espera_cierre').map((a) => a.datos)).toEqual([{ tipo: 'propuesta', enviado: true }]);
  });

  it('valor escrito por la persona: el recordatorio lo resalta; ningún texto lleva USDC', async () => {
    intento({ monto_cop: 18_500, decision: { tipo: 'permitido', avisos: [], montoEscrito: true } });
    await barrer(301);
    await barrer(901);
    expect(enviados[0]?.texto).toBe(
      'Sigo aquí. Si quieres pagar $18.500 (VALOR QUE ESCRIBISTE) en Tienda Don Jose, toca Pagar. Si no, toca Cancelar.',
    );
    for (const m of [...enviados, ...editados]) expect(m.texto).not.toMatch(/USDC|tasa|conversi/i);
  });

  it('sin barrido entre medias: a los 901 s se cierra sin recordatorio previo', async () => {
    intento();
    expect(await barrer(901)).toEqual({ recordatorios: 0, cierres: 1, avisos: 0 });
    expect(enviados.map((e) => e.texto)).toEqual([T.CIERRE_PAGO]);
  });

  it('propuesta sin mensaje enviado (telegram_message_id nulo): no entra al barrido', async () => {
    const i = intento({ telegram_message_id: null });
    await barrer(901);
    expect(i.estado).toBe('propuesto');
    expect(enviados).toEqual([]);
  });

  it('si la persona toca Pagar entre el recordatorio y el cierre, el cierre no hace nada', async () => {
    const i = intento();
    await barrer(301);
    i.estado = 'pagado'; // lo que deja la función de pago atómica
    expect(await barrer(901)).toEqual({ recordatorios: 0, cierres: 0, avisos: 0 });
    expect(enviados).toHaveLength(1);
    expect(editados).toEqual([]);
    expect(auditorias('espera_cierre')).toEqual([]);
  });

  it('si Pagar gana la carrera justo antes del reclamo, el cierre no envía ni edita', async () => {
    const i = intento();
    const d = deps();
    ahora = en(901);
    // El pago ocurre entre la lectura de candidatos y el cierre.
    const original = base.from.bind(base);
    let leidas = 0;
    base.from = (tabla: string) => {
      if (tabla === 'espacios' && ++leidas === 1) i.estado = 'pagado';
      return original(tabla);
    };
    expect(await barrerEsperas(d)).toEqual({ recordatorios: 0, cierres: 0, avisos: 0 });
    expect(i.estado).toBe('pagado');
    expect(enviados).toEqual([]);
    expect(editados).toEqual([]);
  });

  it('intento pagado a los 901 s: estado, mensaje y auditoría sin cambios', async () => {
    const i = intento({ estado: 'pagado' });
    const antes = { ...i };
    expect(await barrer(901)).toEqual({ recordatorios: 0, cierres: 0, avisos: 0 });
    expect(i).toEqual(antes);
    expect(enviados).toEqual([]);
    expect(editados).toEqual([]);
    expect(base.filas('auditoria')).toEqual([]);
    expect(base.escrituras.filter((e) => e.tabla === 'intentos_pago')).toEqual([]);
  });

  it('otros estados (bloqueado, en_excepcion, cancelado) tampoco se tocan', async () => {
    const filas = (['bloqueado', 'en_excepcion', 'cancelado'] as const).map((estado) => intento({ estado }));
    await barrer(5000);
    expect(filas.map((f) => f.estado)).toEqual(['bloqueado', 'en_excepcion', 'cancelado']);
    expect(enviados).toEqual([]);
  });

  it('tras "subir límite" el intento vuelve a propuesto: la espera cuenta desde la respuesta del dueño', async () => {
    const i = intento({ creado_en: en(-3600).toISOString() });
    base.sembrar('solicitudes_excepcion', { id: crypto.randomUUID(), intento_id: i.id, estado: 'limite_subido', resuelta_en: T0.toISOString() });
    expect(await barrer(60)).toEqual({ recordatorios: 0, cierres: 0, avisos: 0 });
    expect(i.estado).toBe('propuesto');
    expect(await barrer(301)).toEqual({ recordatorios: 1, cierres: 0, avisos: 0 });
    expect(await barrer(901)).toEqual({ recordatorios: 0, cierres: 1, avisos: 0 });
  });
});

describe('solicitud de excepción pendiente del dueño', () => {
  it('a los 901 s: no se cancela, no se envía nada y su conversación sigue', async () => {
    const i = intento();
    base.sembrar('solicitudes_excepcion', { id: crypto.randomUUID(), intento_id: i.id, estado: 'pendiente', resuelta_en: null });
    const c = conversacion('esperando_motivo', { intentoId: i.id });
    expect(await barrer(901)).toEqual({ recordatorios: 0, cierres: 0, avisos: 0 });
    expect(i.estado).toBe('propuesto');
    expect(i.recordado_en).toBeNull();
    expect(base.filas('conversaciones')).toEqual([c]);
    expect(c.recordado_en).toBeNull();
    expect(enviados).toEqual([]);
    expect(editados).toEqual([]);
    expect(base.filas('auditoria')).toEqual([]);
  });
});

describe('aprobado por el dueño (aprobado_excepcion)', () => {
  it('recordatorio a los 5 minutos de la aprobación, una sola vez, y nunca se cancela', async () => {
    const i = intento({ estado: 'aprobado_excepcion', monto_cop: 186_000, comercio_nombre: 'DROGUERIA SAN RAFAEL', creado_en: en(-7200).toISOString() });
    base.sembrar('solicitudes_excepcion', { id: crypto.randomUUID(), intento_id: i.id, estado: 'aprobada_una_vez', resuelta_en: T0.toISOString() });
    expect(await barrer(299)).toEqual({ recordatorios: 0, cierres: 0, avisos: 0 });
    expect(await barrer(301)).toEqual({ recordatorios: 1, cierres: 0, avisos: 0 });
    expect(enviados).toEqual([
      { chat: CHAT, texto: 'Sigo aquí. Camilo ya aprobó tu pago de $186.000 en Drogueria San Rafael. Toca Pagar cuando quieras.' },
    ]);
    for (const s of [901, 5000, 86_000]) expect(await barrer(s)).toEqual({ recordatorios: 0, cierres: 0, avisos: 0 });
    expect(i.estado).toBe('aprobado_excepcion');
    expect(enviados).toHaveLength(1);
    expect(editados).toEqual([]);
  });
});

describe('conversaciones: escribir el valor y escribir el motivo', () => {
  it('valor: 299 nada, 301 recordatorio, 899 nada, 901 cierre (se borra), repetir no repite', async () => {
    conversacion('esperando_monto', { cadena: 'x', textoPersona: null, fallos: 0 });
    expect(await barrer(299)).toEqual({ recordatorios: 0, cierres: 0, avisos: 0 });
    expect(await barrer(301)).toEqual({ recordatorios: 1, cierres: 0, avisos: 0 });
    expect(await barrer(899)).toEqual({ recordatorios: 0, cierres: 0, avisos: 0 });
    expect(await barrer(901)).toEqual({ recordatorios: 0, cierres: 1, avisos: 0 });
    expect(await barrer(960)).toEqual({ recordatorios: 0, cierres: 0, avisos: 0 });
    expect(enviados.map((e) => e.texto)).toEqual([
      'Sigo aquí. Escribe el valor que vas a pagar, por ejemplo 18500 o 18 mil.',
      'No recibí respuesta, cancelé este pago. No se movió plata. Cuando quieras, mándame otra vez la foto del QR.',
    ]);
    expect(base.filas('conversaciones')).toEqual([]);
    expect(editados).toEqual([]);
  });

  it('motivo: recordatorio y cierre con el nombre del dueño; el intento bloqueado no cambia', async () => {
    const i = intento({ estado: 'bloqueado' });
    conversacion('esperando_motivo', { intentoId: i.id });
    await barrer(301);
    await barrer(901);
    expect(enviados.map((e) => e.texto)).toEqual([
      'Sigo aquí. Cuéntale a Camilo para qué es el pago, o toca Enviar sin motivo.',
      'No recibí respuesta, así que no le envié la solicitud a Camilo. No se movió plata. Si la necesitas, manda otra vez la foto del QR.',
    ]);
    expect(i.estado).toBe('bloqueado');
    expect(base.filas('conversaciones')).toEqual([]);
  });

  it('motivo cuya solicitud ya existe (cualquier estado): no se recuerda ni se cierra', async () => {
    const i = intento({ estado: 'cancelado' });
    base.sembrar('solicitudes_excepcion', { id: crypto.randomUUID(), intento_id: i.id, estado: 'rechazada', resuelta_en: T0.toISOString() });
    conversacion('esperando_motivo', { intentoId: i.id });
    await barrer(301);
    await barrer(901);
    expect(enviados).toEqual([]);
    expect(base.filas('conversaciones')).toHaveLength(1);
  });

  it('la persona respondió (fijar reinicia creado_en): cuenta de nuevo desde ahí', async () => {
    const c = conversacion('esperando_monto', { fallos: 0 });
    await barrer(301);
    // Lo que hace `fijar` tras un valor inválido.
    c.creado_en = en(400).toISOString();
    c.expira_en = en(400 + VIGENCIA_MINUTOS * 60).toISOString();
    c.recordado_en = null;
    expect(await barrer(699)).toEqual({ recordatorios: 0, cierres: 0, avisos: 0 });
    expect(await barrer(701)).toEqual({ recordatorios: 1, cierres: 0, avisos: 0 });
    expect(await barrer(1299)).toEqual({ recordatorios: 0, cierres: 0, avisos: 0 });
    expect(await barrer(1301)).toEqual({ recordatorios: 0, cierres: 1, avisos: 0 });
  });

  it('la persona responde justo entre la lectura y el cierre: la conversación nueva no se borra ni se avisa', async () => {
    const c = conversacion('esperando_monto', { fallos: 0 });
    ahora = en(901);
    const original = base.from.bind(base);
    let leidas = 0;
    base.from = (tabla: string) => {
      if (tabla === 'espacios' && ++leidas === 1) {
        c.creado_en = en(900).toISOString(); // `fijar` tras un valor inválido
        c.expira_en = en(900 + VIGENCIA_MINUTOS * 60).toISOString();
      }
      return original(tabla);
    };
    expect(await barrerEsperas(deps())).toEqual({ recordatorios: 0, cierres: 0, avisos: 0 });
    expect(base.filas('conversaciones')).toEqual([c]);
    expect(enviados).toEqual([]);
  });

  it('conversación vencida: no entra al barrido', async () => {
    const c = conversacion('esperando_monto');
    c.expira_en = en(600).toISOString();
    await barrer(901);
    expect(enviados).toEqual([]);
    expect(base.filas('conversaciones')).toHaveLength(1);
  });
});

describe('idempotencia y concurrencia', () => {
  it('10 llamadas seguidas a los 901 s: exactamente un mensaje de cierre y una auditoría espera_cierre', async () => {
    intento();
    for (let k = 0; k < 10; k++) await barrer(901);
    expect(enviados.filter((e) => e.texto === T.CIERRE_PAGO)).toHaveLength(1);
    expect(auditorias('espera_cierre')).toHaveLength(1);
  });

  it('10 barridos simultáneos: un recordatorio y un cierre por espera en total', async () => {
    intento();
    conversacion('esperando_monto');
    ahora = en(301);
    const r1 = await Promise.all(Array.from({ length: 10 }, () => barrerEsperas(deps())));
    ahora = en(901);
    const r2 = await Promise.all(Array.from({ length: 10 }, () => barrerEsperas(deps())));
    const suma = [...r1, ...r2].reduce((a, r) => ({ recordatorios: a.recordatorios + r.recordatorios, cierres: a.cierres + r.cierres, avisos: a.avisos + r.avisos }), {
      recordatorios: 0,
      cierres: 0,
      avisos: 0,
    });
    expect(suma).toEqual({ recordatorios: 2, cierres: 2, avisos: 0 });
    expect(enviados).toHaveLength(4);
    expect(editados).toHaveLength(1);
    expect(auditorias('espera_recordatorio')).toHaveLength(2);
    expect(auditorias('espera_cierre')).toHaveLength(2);
  });

  it('nunca llama a la confirmación de pagos, a Belo ni a funciones SQL', async () => {
    intento();
    intento({ estado: 'aprobado_excepcion' });
    conversacion('esperando_monto');
    await barrer(301);
    await barrer(901);
    expect(espias.confirmar).not.toHaveBeenCalled();
    expect(espias.cancelar).not.toHaveBeenCalled();
    expect(espias.belo).not.toHaveBeenCalled();
    expect(base.rpc).not.toHaveBeenCalled();
    const fuente = readFileSync(fileURLToPath(new URL('./barrido.ts', import.meta.url)), 'utf8');
    expect(fuente).not.toMatch(/from '@\/(pagos|belo)/);
    expect(fuente).not.toMatch(/\.rpc\(/);
  });
});

describe('a quién NO se le escribe', () => {
  it('llave sin chat: la propuesta se cierra a los 901 s sin enviar ni editar', async () => {
    base.filas('llaves')[0]!.telegram_chat_id = null;
    const i = intento();
    expect(await barrer(301)).toEqual({ recordatorios: 0, cierres: 0, avisos: 0 });
    expect(await barrer(901)).toEqual({ recordatorios: 0, cierres: 1, avisos: 0 });
    expect(i.estado).toBe('cancelado');
    expect(enviados).toEqual([]);
    expect(editados).toEqual([]);
    expect(auditorias('espera_cierre').map((a) => a.datos)).toEqual([{ tipo: 'propuesta', enviado: false }]);
  });

  it('la llave se vinculó a otro chat después de la propuesta: se cierra sin escribir', async () => {
    const i = intento();
    base.filas('llaves')[0]!.telegram_chat_id = 990_000_777;
    base.sembrar('auditoria', { id: crypto.randomUUID(), llave_id: LLAVE, evento: 'llave_vinculada', creado_en: en(10).toISOString() });
    await barrer(301);
    await barrer(901);
    expect(i.estado).toBe('cancelado');
    expect(enviados).toEqual([]);
    expect(editados).toEqual([]);
  });

  it('conversación de un chat que ya no tiene llave (u otra de otro dueño): se cierra sin enviar', async () => {
    conversacion('esperando_monto', {}, 990_000_555);
    const ajena = conversacion('esperando_monto', {}, 990_000_556);
    base.sembrar('llaves', { id: crypto.randomUUID(), dueno_id: '33333333-3333-4333-8333-333333333333', telegram_chat_id: 990_000_556, estado: 'activa' });
    await barrer(301);
    expect(await barrer(901)).toEqual({ recordatorios: 0, cierres: 2, avisos: 0 });
    expect(enviados).toEqual([]);
    expect(base.filas('conversaciones')).not.toContain(ajena);
  });

  it('espacio vencido: ni recordatorio ni cierre, nada cambia', async () => {
    base.filas('espacios')[0]!.expira_en = en(100).toISOString();
    const i = intento();
    conversacion('esperando_monto');
    await barrer(301);
    await barrer(901);
    expect(i.estado).toBe('propuesto');
    expect(enviados).toEqual([]);
    expect(base.filas('conversaciones')).toHaveLength(1);
  });
});

describe('Telegram falla', () => {
  it('el recordatorio no se reintenta ni cuenta como enviado; el cierre cancela igual', async () => {
    const i = intento();
    telegramFalla = true;
    expect(await barrer(301)).toEqual({ recordatorios: 0, cierres: 0, avisos: 0 });
    expect(await barrer(360)).toEqual({ recordatorios: 0, cierres: 0, avisos: 0 });
    expect(enviados).toHaveLength(1); // un solo intento de envío
    expect(auditorias('espera_recordatorio').map((a) => a.datos)).toEqual([{ tipo: 'propuesta', enviado: false }]);
    expect(await barrer(901)).toEqual({ recordatorios: 0, cierres: 1, avisos: 0 });
    expect(await barrer(960)).toEqual({ recordatorios: 0, cierres: 0, avisos: 0 });
    expect(i.estado).toBe('cancelado');
    expect(enviados).toHaveLength(2);
    expect(auditorias('espera_cierre').map((a) => a.datos)).toEqual([{ tipo: 'propuesta', enviado: false }]);
  });
});

describe('tope de trabajo por llamada', () => {
  it(`como mucho ${50} acciones por barrido; el resto lo recoge el siguiente`, async () => {
    for (let k = 0; k < 60; k++) {
      const dueno = crypto.randomUUID();
      const llave = crypto.randomUUID();
      sembrarEspacio(dueno, llave, 991_000_000 + k);
      intento({ dueno_id: dueno, llave_id: llave });
    }
    expect(await barrer(301)).toEqual({ recordatorios: 50, cierres: 0, avisos: 0 });
    expect(await barrer(302)).toEqual({ recordatorios: 10, cierres: 0, avisos: 0 });
    expect(await barrer(303, 5)).toEqual({ recordatorios: 0, cierres: 0, avisos: 0 });
    expect(await barrer(901, 5)).toEqual({ recordatorios: 0, cierres: 5, avisos: 0 });
  });
});

describe('correcciones del verificador', () => {
  it('llave congelada: no se recuerda (ni se reclama la marca); a los 900 s se cierra igual', async () => {
    base.filas('llaves')[0]!.estado = 'congelada';
    const i = intento();
    expect(await barrer(301)).toEqual({ recordatorios: 0, cierres: 0, avisos: 0 });
    expect(i.recordado_en).toBeNull();
    expect(enviados).toEqual([]);
    expect(await barrer(901)).toEqual({ recordatorios: 0, cierres: 1, avisos: 0 });
    expect(i.estado).toBe('cancelado');
    expect(enviados.map((e) => e.texto)).toEqual([T.CIERRE_PAGO]);
  });

  it('llave congelada: un aprobado no recibe recordatorio', async () => {
    base.filas('llaves')[0]!.estado = 'congelada';
    const i = intento({ estado: 'aprobado_excepcion' });
    base.sembrar('solicitudes_excepcion', { id: crypto.randomUUID(), intento_id: i.id, estado: 'aprobada_una_vez', resuelta_en: T0.toISOString() });
    for (const s of [301, 901, 3000]) expect(await barrer(s)).toEqual({ recordatorios: 0, cierres: 0, avisos: 0 });
    expect(i.recordado_en).toBeNull();
    expect(i.estado).toBe('aprobado_excepcion');
    expect(enviados).toEqual([]);
  });

  it('propuesta de hace 3 horas: se cierra sin escribir al chat (ni editar), auditoría enviado:false', async () => {
    const i = intento({ creado_en: en(-3 * 3600).toISOString() });
    expect(await barrer(0)).toEqual({ recordatorios: 0, cierres: 1, avisos: 0 });
    expect(i.estado).toBe('cancelado');
    expect(i.recordado_en).toBeNull();
    expect(enviados).toEqual([]);
    expect(editados).toEqual([]);
    expect(auditorias('espera_cierre').map((a) => a.datos)).toEqual([{ tipo: 'propuesta', enviado: false }]);
    expect(auditorias('espera_recordatorio')).toEqual([]);
  });

  it('aprobado sin recordatorio previo, primer barrido a los 901 s: solo recordatorio, nunca cancelado', async () => {
    const i = intento({ estado: 'aprobado_excepcion', creado_en: en(-600).toISOString() });
    base.sembrar('solicitudes_excepcion', { id: crypto.randomUUID(), intento_id: i.id, estado: 'aprobada_una_vez', resuelta_en: T0.toISOString() });
    expect(await barrer(901)).toEqual({ recordatorios: 1, cierres: 0, avisos: 0 });
    for (const s of [902, 1800, 3500, 7200]) expect(await barrer(s)).toEqual({ recordatorios: 0, cierres: 0, avisos: 0 });
    expect(i.estado).toBe('aprobado_excepcion');
    expect(enviados).toHaveLength(1);
    expect(auditorias('espera_cierre')).toEqual([]);
  });

  it('motivo: si la solicitud aparece justo después del borrado, no se dice "no le envié la solicitud"', async () => {
    const i = intento({ estado: 'bloqueado' });
    conversacion('esperando_motivo', { intentoId: i.id });
    const original = base.from.bind(base);
    let lecturas = 0;
    base.from = (tabla: string) => {
      // 1: lectura en lote, 2: lectura de avisos del dueño (S-146), 3: comprobación antes de borrar, 4: relectura después de borrar.
      if (tabla === 'solicitudes_excepcion' && ++lecturas === 4) {
        base.sembrar('solicitudes_excepcion', { id: crypto.randomUUID(), intento_id: i.id, estado: 'pendiente', resuelta_en: null });
      }
      return original(tabla);
    };
    expect(await barrer(901)).toEqual({ recordatorios: 0, cierres: 1, avisos: 0 });
    expect(lecturas).toBe(4);
    expect(enviados).toEqual([]);
    expect(auditorias('espera_cierre').map((a) => a.datos)).toEqual([{ tipo: 'motivo', enviado: false }]);
  });

  it('presupuesto de tiempo: deja de empezar acciones pasados 45 s; el resto lo hace el siguiente barrido', async () => {
    expect(PRESUPUESTO_MS).toBe(45_000);
    for (let k = 0; k < 5; k++) {
      const dueno = crypto.randomUUID();
      const llave = crypto.randomUUID();
      sembrarEspacio(dueno, llave, 992_000_000 + k);
      intento({ dueno_id: dueno, llave_id: llave });
    }
    let t = 0;
    ahora = en(301);
    // Cada consulta del reloj avanza 20 s: arranque 0, antes de la 1.ª acción 20, 2.ª 40, 3.ª 60 (se corta).
    const r = await barrerEsperas({ ...deps(), cronometro: () => {
        const v = t;
        t += 20_000;
        return v;
      },
    });
    expect(r).toEqual({ recordatorios: 2, cierres: 0, avisos: 0 });
    expect(await barrerEsperas(deps())).toEqual({ recordatorios: 3, cierres: 0, avisos: 0 });
  });
});

// --- S-146: el dueño todavía no responde -------------------------------------------

describe('S-146: aviso de que el dueño no responde', () => {
  const TEXTO = 'Camilo todavía no responde. Tu solicitud de $35.000 en Tienda Don Jose sigue en espera; te aviso apenas decida.';

  function solicitud(p: Partial<Fila> = {}, estadoIntento = 'en_excepcion'): { sol: Fila; i: Fila } {
    const i = intento({ estado: estadoIntento, telegram_message_id: null });
    const sol = base.sembrar('solicitudes_excepcion', {
      id: crypto.randomUUID(),
      dueno_id: DUENO,
      llave_id: LLAVE,
      intento_id: i.id,
      estado: 'pendiente',
      resuelta_en: null,
      aviso_espera_en: null,
      creado_en: T0.toISOString(),
      ...p,
    });
    return { sol, i };
  }

  it('constante y función pura: 300 s, hasta una hora', () => {
    expect(ESPERA_DUENO_S).toBe(300);
    expect(debeAvisarDueno(299)).toBe(false);
    expect(debeAvisarDueno(301)).toBe(true);
    expect(debeAvisarDueno(3600)).toBe(true);
    expect(debeAvisarDueno(3601)).toBe(false);
    expect(debeAvisarDueno(Number.NaN)).toBe(false);
  });

  it('299 s nada; 301 s un aviso; repetir (también a los 15 min) no repite; no cambia solicitud ni intento', async () => {
    const { sol, i } = solicitud();
    const antesIntento = { ...i };
    expect(await barrer(299)).toEqual({ recordatorios: 0, cierres: 0, avisos: 0 });
    expect(enviados).toEqual([]);
    expect(await barrer(301)).toEqual({ recordatorios: 0, cierres: 0, avisos: 1 });
    expect(enviados).toEqual([{ chat: CHAT, texto: TEXTO }]);
    for (const s of [302, 600, 900, 901, 1800, 3000]) expect(await barrer(s)).toEqual({ recordatorios: 0, cierres: 0, avisos: 0 });
    expect(enviados).toHaveLength(1);
    expect(sol.estado).toBe('pendiente');
    expect(sol.aviso_espera_en).toBe(en(301).toISOString());
    expect(i).toEqual(antesIntento);
    expect(editados).toEqual([]);
    expect(auditorias('espera_dueno_aviso').map((a) => a.datos)).toEqual([{ enviado: true }]);
    expect(TEXTO).not.toMatch(/USDC/);
  });

  it('el aviso no mueve plata: el barrido no llama a pagos, Belo ni funciones SQL', async () => {
    solicitud();
    await barrer(301);
    expect(espias.confirmar).not.toHaveBeenCalled();
    expect(espias.cancelar).not.toHaveBeenCalled();
    expect(espias.belo).not.toHaveBeenCalled();
    expect(base.rpc).not.toHaveBeenCalled();
  });

  it('solicitud ya resuelta (cualquier estado): nada', async () => {
    for (const estado of ['aprobada_una_vez', 'limite_subido', 'rechazada']) solicitud({ estado, resuelta_en: en(60).toISOString() });
    expect(await barrer(301)).toEqual({ recordatorios: 0, cierres: 0, avisos: 0 });
    expect(enviados).toEqual([]);
  });

  it('si el dueño resuelve en la carrera (entre la lectura y el reclamo), no se envía ni se marca', async () => {
    const { sol } = solicitud();
    ahora = en(301);
    const original = base.from.bind(base);
    let leidas = 0;
    base.from = (tabla: string) => {
      if (tabla === 'espacios' && ++leidas === 1) sol.estado = 'aprobada_una_vez';
      return original(tabla);
    };
    expect(await barrerEsperas(deps())).toEqual({ recordatorios: 0, cierres: 0, avisos: 0 });
    expect(enviados).toEqual([]);
    expect(sol.aviso_espera_en).toBeNull();
    expect(auditorias('espera_dueno_aviso')).toEqual([]);
  });

  it('chat desvinculado (llave sin chat): se marca sin enviar, auditoría enviado:false', async () => {
    base.filas('llaves')[0]!.telegram_chat_id = null;
    const { sol } = solicitud();
    expect(await barrer(301)).toEqual({ recordatorios: 0, cierres: 0, avisos: 0 });
    expect(await barrer(400)).toEqual({ recordatorios: 0, cierres: 0, avisos: 0 });
    expect(enviados).toEqual([]);
    expect(sol.aviso_espera_en).not.toBeNull();
    expect(auditorias('espera_dueno_aviso').map((a) => a.datos)).toEqual([{ enviado: false }]);
  });

  it('la llave se revinculó después de la solicitud, o es de otro dueño: no se escribe a ese chat', async () => {
    solicitud();
    base.filas('llaves')[0]!.telegram_chat_id = 990_000_777;
    base.sembrar('auditoria', { id: crypto.randomUUID(), llave_id: LLAVE, evento: 'llave_vinculada', creado_en: en(10).toISOString() });
    await barrer(301);
    expect(enviados).toEqual([]);

    base = new Base();
    sembrarEspacio();
    base.filas('llaves')[0]!.dueno_id = '33333333-3333-4333-8333-333333333333';
    solicitud();
    await barrer(301);
    expect(enviados).toEqual([]);
  });

  it('espacio vencido: nada, ni marca', async () => {
    base.filas('espacios')[0]!.expira_en = en(100).toISOString();
    const { sol } = solicitud();
    expect(await barrer(301)).toEqual({ recordatorios: 0, cierres: 0, avisos: 0 });
    expect(enviados).toEqual([]);
    expect(sol.aviso_espera_en).toBeNull();
  });

  it('solicitud de más de una hora: no se avisa ni se marca', async () => {
    const { sol } = solicitud();
    expect(await barrer(3601)).toEqual({ recordatorios: 0, cierres: 0, avisos: 0 });
    expect(enviados).toEqual([]);
    expect(sol.aviso_espera_en).toBeNull();
  });

  it('intento ya pagado o cancelado: no se avisa', async () => {
    solicitud({}, 'cancelado');
    solicitud({}, 'pagado');
    await barrer(301);
    expect(enviados).toEqual([]);
  });

  it('sin nombre del dueño en la base: respaldo "quien te dio la llave"', async () => {
    base.tablas.duenos = [];
    solicitud();
    await barrer(301);
    expect(enviados[0]?.texto).toBe(
      'quien te dio la llave todavía no responde. Tu solicitud de $35.000 en Tienda Don Jose sigue en espera; te aviso apenas decida.',
    );
  });

  it('Telegram falla: no se reintenta, no cuenta y la auditoría dice enviado:false', async () => {
    solicitud();
    telegramFalla = true;
    expect(await barrer(301)).toEqual({ recordatorios: 0, cierres: 0, avisos: 0 });
    expect(await barrer(360)).toEqual({ recordatorios: 0, cierres: 0, avisos: 0 });
    expect(enviados).toHaveLength(1);
    expect(auditorias('espera_dueno_aviso').map((a) => a.datos)).toEqual([{ enviado: false }]);
  });

  it('10 barridos simultáneos: un solo aviso y una sola auditoría', async () => {
    solicitud();
    ahora = en(301);
    const rs = await Promise.all(Array.from({ length: 10 }, () => barrerEsperas(deps())));
    expect(rs.reduce((n, r) => n + r.avisos, 0)).toBe(1);
    expect(enviados).toHaveLength(1);
    expect(auditorias('espera_dueno_aviso')).toHaveLength(1);
  });

  it('convive con el cierre: la solicitud pendiente se avisa y su intento no se cancela a los 901 s', async () => {
    const { i } = solicitud();
    await barrer(301);
    await barrer(901);
    expect(i.estado).toBe('en_excepcion');
    expect(enviados).toHaveLength(1);
  });

  it('respeta el tope de acciones por barrido', async () => {
    for (let k = 0; k < 60; k++) {
      const dueno = crypto.randomUUID();
      const llave = crypto.randomUUID();
      sembrarEspacio(dueno, llave, 992_000_000 + k);
      const i = intento({ dueno_id: dueno, llave_id: llave, estado: 'en_excepcion', telegram_message_id: null });
      base.sembrar('solicitudes_excepcion', {
        id: crypto.randomUUID(), dueno_id: dueno, llave_id: llave, intento_id: i.id, estado: 'pendiente', aviso_espera_en: null, creado_en: T0.toISOString(),
      });
    }
    expect((await barrer(301)).avisos).toBe(50);
    expect((await barrer(302)).avisos).toBe(10);
  });
});

describe('S-166 fix: recordatorio con un enlace de verificación vigente', () => {
  afterEach(() => vi.unstubAllEnvs());

  const enlace = (intentoId: unknown, p: Fila = {}): Fila =>
    base.sembrar('verificaciones_pago', {
      id: crypto.randomUUID(),
      intento_id: intentoId,
      usado_en: null,
      en_uso_hasta: null,
      expira_en: en(600).toISOString(),
      ...p,
    });

  it('encendido y con enlace vigente: la propuesta dice "Confirmar que soy yo" (ya no hay Pagar)', async () => {
    vi.stubEnv('VERIFICACION_SIMULADA', '1');
    const i = intento();
    enlace(i.id);
    expect(await barrer(301)).toEqual({ recordatorios: 1, cierres: 0, avisos: 0 });
    expect(enviados).toEqual([
      { chat: CHAT, texto: 'Sigo aquí. Si quieres pagar $35.000 en Tienda Don Jose, toca Confirmar que soy yo. Si no, toca Cancelar.' },
    ]);
  });

  it('encendido y aprobado con enlace vigente', async () => {
    vi.stubEnv('VERIFICACION_SIMULADA', '1');
    const i = intento({ estado: 'aprobado_excepcion', monto_cop: 186_000, comercio_nombre: 'DROGUERIA SAN RAFAEL', creado_en: en(-7200).toISOString() });
    base.sembrar('solicitudes_excepcion', { id: crypto.randomUUID(), intento_id: i.id, estado: 'aprobada_una_vez', resuelta_en: T0.toISOString() });
    enlace(i.id);
    await barrer(301);
    expect(enviados).toEqual([
      { chat: CHAT, texto: 'Sigo aquí. Camilo ya aprobó tu pago de $186.000 en Drogueria San Rafael. Toca Confirmar que soy yo cuando quieras.' },
    ]);
  });

  it('encendido sin enlace, con enlace usado o vencido: el texto de siempre (Pagar)', async () => {
    vi.stubEnv('VERIFICACION_SIMULADA', '1');
    const i = intento();
    enlace(i.id, { usado_en: T0.toISOString(), resultado: 'reemplazado' });
    enlace(i.id, { expira_en: en(300).toISOString() }); // vence antes del barrido de los 301 s
    await barrer(301);
    expect(enviados).toEqual([
      { chat: CHAT, texto: 'Sigo aquí. Si quieres pagar $35.000 en Tienda Don Jose, toca Pagar. Si no, toca Cancelar.' },
    ]);
  });

  it('encendido y el enlace ENTREGADO venció sin usarse: nombra "Pedir otro enlace" (propuesta y aprobado)', async () => {
    vi.stubEnv('VERIFICACION_SIMULADA', '1');
    const i = intento();
    enlace(i.id, { expira_en: en(300).toISOString(), telegram_message_id: 777 });
    const a = intento({ estado: 'aprobado_excepcion', monto_cop: 186_000, comercio_nombre: 'DROGUERIA SAN RAFAEL', creado_en: en(-7200).toISOString() });
    base.sembrar('solicitudes_excepcion', { id: crypto.randomUUID(), intento_id: a.id, estado: 'aprobada_una_vez', resuelta_en: T0.toISOString() });
    enlace(a.id, { expira_en: en(-60).toISOString(), telegram_message_id: '778' });
    await barrer(301);
    expect(enviados.map((m) => m.texto).sort()).toEqual([
      'Sigo aquí. Camilo ya aprobó tu pago de $186.000 en Drogueria San Rafael. Toca Pedir otro enlace cuando quieras.',
      'Sigo aquí. Si quieres pagar $35.000 en Tienda Don Jose, toca Pedir otro enlace. Si no, toca Cancelar.',
    ]);
  });

  it('apagado: no lee verificaciones_pago y el texto es el de siempre aunque haya enlace', async () => {
    vi.stubEnv('VERIFICACION_SIMULADA', '');
    const i = intento();
    enlace(i.id);
    const desde = vi.spyOn(base, 'from');
    await barrer(301);
    expect(desde.mock.calls.map((c) => c[0])).not.toContain('verificaciones_pago');
    expect(enviados[0]?.texto).toBe('Sigo aquí. Si quieres pagar $35.000 en Tienda Don Jose, toca Pagar. Si no, toca Cancelar.');
  });

  it('encendido y la lectura del enlace falla: el texto de siempre y el recordatorio sale igual', async () => {
    vi.stubEnv('VERIFICACION_SIMULADA', '1');
    intento();
    const original = base.from.bind(base);
    vi.spyOn(base, 'from').mockImplementation((t: string) => {
      if (t === 'verificaciones_pago') throw new Error('caída');
      return original(t);
    });
    expect(await barrer(301)).toEqual({ recordatorios: 1, cierres: 0, avisos: 0 });
    expect(enviados[0]?.texto).toContain('toca Pagar');
  });
});
