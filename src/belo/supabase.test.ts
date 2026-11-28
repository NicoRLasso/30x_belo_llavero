import { describe, expect, it, vi } from "vitest";

// `server-only` lo resuelve el compilador de Next; en Vitest no existe.
vi.mock("server-only", () => ({}));

import {
  estadoDeLlave,
  evaluarConRegistro,
  llavePorChat,
  llavePorId,
  ultimosMovimientos,
  type DepsLlaves,
} from "@/datos/llaves";
import type { EstadoLlave, Reglas } from "@/dominio/tipos";
import { ErrorBelo } from "./gateway";
import { crearBeloSupabase } from "./index";
import {
  crearAlmacenSupabase,
  ejecutarPagoAtomico,
  ErrorAlmacenBelo,
  ErrorPago,
  traducirErrorPago,
  type ClienteBelo,
  type EntradaPago,
} from "./supabase";

// ---------------------------------------------------------------------------
// Cliente simulado: un subconjunto del constructor de consultas de supabase-js
// que filtra filas en memoria.
// ---------------------------------------------------------------------------

type Fila = Record<string, unknown>;
type Resp = { data: unknown; error: { code: string; message: string } | null; count?: number | null };

interface Falso {
  tablas: Record<string, Fila[]>;
  rpc: (fn: string, args: Fila) => Resp;
  errores: Record<string, { code: string; message: string }>;
  insertados: { tabla: string; fila: Fila }[];
  llamadasRpc: { fn: string; args: Fila }[];
}

function clienteFalso(inicial: Partial<Falso> = {}) {
  const f: Falso = {
    tablas: inicial.tablas ?? {},
    rpc: inicial.rpc ?? (() => ({ data: null, error: null })),
    errores: inicial.errores ?? {},
    insertados: [],
    llamadasRpc: [],
  };
  const from = (tabla: string) => {
    const filtros: ((r: Fila) => boolean)[] = [];
    let orden: { col: string; asc: boolean } | null = null;
    let limite = Infinity;
    let desde = 0;
    let head = false;
    let conteo = false;
    let unico = false;
    const resolver = (): Resp => {
      const err = f.errores[tabla];
      if (err) return { data: null, error: err };
      let filas = (f.tablas[tabla] ?? []).filter((r) => filtros.every((p) => p(r)));
      if (orden) {
        const { col, asc } = orden;
        filas = [...filas].sort((a, b) => (String(a[col]) < String(b[col]) ? -1 : 1) * (asc ? 1 : -1));
      }
      const total = filas.length;
      filas = filas.slice(desde, Math.min(filas.length, desde + limite));
      if (unico) return { data: filas[0] ?? null, error: null };
      return { data: head ? null : filas, error: null, count: conteo ? total : null };
    };
    const q = {
      select(_cols?: string, opc?: { count?: string; head?: boolean }) {
        conteo = opc?.count === "exact";
        head = opc?.head === true;
        return q;
      },
      eq(col: string, val: unknown) {
        filtros.push((r) => r[col] === val);
        return q;
      },
      gte(col: string, val: string) {
        filtros.push((r) => String(r[col]) >= val);
        return q;
      },
      order(col: string, opc?: { ascending?: boolean }) {
        orden = { col, asc: opc?.ascending !== false };
        return q;
      },
      limit(n: number) {
        limite = n;
        return q;
      },
      range(a: number, b: number) {
        desde = a;
        limite = b - a + 1;
        return q;
      },
      maybeSingle() {
        unico = true;
        return Promise.resolve(resolver());
      },
      insert(fila: Fila) {
        f.insertados.push({ tabla, fila });
        const err = f.errores[tabla];
        return Promise.resolve({ data: null, error: err ?? null });
      },
      then<T>(ok: (r: Resp) => T) {
        return Promise.resolve(resolver()).then(ok);
      },
    };
    return q;
  };
  const cliente = {
    from,
    rpc: async (fn: string, args: Fila) => {
      f.llamadasRpc.push({ fn, args });
      return f.rpc(fn, args);
    },
  } as unknown as ClienteBelo;
  return { cliente, f };
}

const DUENO = "a0000000-0000-4000-8000-00000000000a";
const OTRO_DUENO = "a0000000-0000-4000-8000-0000000000bb";
const LLAVE = "b0000000-0000-4000-8000-00000000000b";
const INTENTO = "c0000000-0000-4000-8000-00000000000c";
const SWAP = "d0000000-0000-4000-8000-00000000000d";
const PAGO = "e0000000-0000-4000-8000-00000000000e";
const MOV = "f0000000-0000-4000-8000-00000000000f";

const intentoFila = {
  id: INTENTO,
  dueno_id: DUENO,
  llave_id: LLAVE,
  comercio_llave: "@tienda",
  qr_trxid: null,
};

const entrada: EntradaPago = {
  duenoId: DUENO,
  llaveId: LLAVE,
  intentoId: INTENTO,
  swapId: SWAP,
  comercioLlave: "@tienda",
  qrTrxid: null,
  claveIdempotencia: `intento:${INTENTO}`,
};

const respuestaOk = (repetido: boolean) => ({
  id: MOV,
  dueno_id: DUENO,
  llave_id: LLAVE,
  intento_id: INTENTO,
  clave_idempotencia: `intento:${INTENTO}`,
  monto_cop: 35000,
  usdc_micro: 9736882,
  tasa_aplicada: 3594.58,
  costo_conversion_cop: 354,
  comercio_nombre: "TIENDA DON JOSE",
  comercio_ciudad: "MEDELLIN",
  categoria: "mercado",
  comercio_nuevo: true,
  excepcion_id: null,
  creado_en: "2026-11-28T12:00:00.123456+00:00",
  repetido,
  pago: {
    id: PAGO,
    dueno_id: DUENO,
    llave_id: LLAVE,
    intento_id: INTENTO,
    swap_id: SWAP,
    comercio_llave: "@tienda",
    monto_cop: 35000,
    qr_trxid: null,
    creado_en: "2026-11-28T12:00:00.123456+00:00",
  },
});

const errorP = (message: string) => ({ data: null, error: { code: "P0001", message } });

async function capturar(p: Promise<unknown>): Promise<unknown> {
  try {
    await p;
  } catch (e) {
    return e;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Traducción de errores
// ---------------------------------------------------------------------------

describe("traducción de errores de belo_ejecutar_pago", () => {
  const casosBelo = [
    "COTIZACION_VENCIDA",
    "COTIZACION_USADA",
    "COTIZACION_INEXISTENTE",
    "SALDO_INSUFICIENTE",
    "MONTO_INVALIDO",
    "QR_YA_PAGADO",
    "CLAVE_REUTILIZADA",
  ] as const;
  const casosPago = [
    "LLAVE_NO_ACTIVA",
    "INTENTO_INVALIDO",
    "PERMISO_INVALIDO",
    "COTIZACION_INVALIDA",
    "SUPERA_TOPE",
    "SUPERA_CUPO",
  ] as const;

  it.each(casosBelo)("%s → ErrorBelo con el mismo código", async (codigo) => {
    const { cliente } = clienteFalso({ tablas: { intentos_pago: [intentoFila] }, rpc: () => errorP(codigo) });
    const e = await capturar(ejecutarPagoAtomico(cliente, entrada, () => {}));
    expect(e).toBeInstanceOf(ErrorBelo);
    expect((e as ErrorBelo).codigo).toBe(codigo);
  });

  it.each(casosPago)("%s → ErrorPago con el mismo código", async (codigo) => {
    const { cliente } = clienteFalso({ tablas: { intentos_pago: [intentoFila] }, rpc: () => errorP(codigo) });
    const e = await capturar(ejecutarPagoAtomico(cliente, entrada, () => {}));
    expect(e).toBeInstanceOf(ErrorPago);
    expect((e as ErrorPago).codigo).toBe(codigo);
  });

  it("un error desconocido o de permiso se oculta y se registra solo el código", () => {
    const logs: string[] = [];
    const e1 = traducirErrorPago({ code: "42501", message: "permission denied for function belo_ejecutar_pago" }, (m) =>
      logs.push(m),
    );
    const e2 = traducirErrorPago({ code: "P0001", message: "OTRA_COSA" }, (m) => logs.push(m));
    const e3 = traducirErrorPago({ code: "23505", message: "SUPERA_TOPE" }, (m) => logs.push(m));
    for (const e of [e1, e2, e3]) {
      expect(e).toBeInstanceOf(ErrorAlmacenBelo);
      expect(e.message).not.toMatch(/permission|OTRA_COSA|belo_ejecutar_pago/);
    }
    expect(logs).toHaveLength(3);
    expect(logs.join(" ")).not.toContain("permission denied");
  });
});

// ---------------------------------------------------------------------------
// ejecutarPagoAtomico
// ---------------------------------------------------------------------------

describe("ejecutarPagoAtomico", () => {
  it("llama a la función con intento, swap y clave, sin parámetro de permiso, y mapea el resultado", async () => {
    const { cliente, f } = clienteFalso({
      tablas: { intentos_pago: [intentoFila] },
      rpc: () => ({ data: respuestaOk(false), error: null }),
    });
    const r = await ejecutarPagoAtomico(cliente, entrada);
    expect(f.llamadasRpc).toEqual([
      { fn: "belo_ejecutar_pago", args: { p_intento: INTENTO, p_swap: SWAP, p_clave: `intento:${INTENTO}` } },
    ]);
    expect(r).toMatchObject({
      repetido: false,
      usdcMicro: 9736882,
      tasaAplicada: 3594.58,
      costoConversionCop: 354,
      pago: { id: PAGO, intentoId: INTENTO, swapId: SWAP, comercioLlave: "@tienda", montoCop: 35000, qrTrxid: null },
      movimiento: { id: MOV, comercioNuevo: true, excepcionId: null },
    });
  });

  it("devuelve repetido = true cuando la base lo indica", async () => {
    const { cliente } = clienteFalso({
      tablas: { intentos_pago: [intentoFila] },
      rpc: () => ({ data: respuestaOk(true), error: null }),
    });
    expect((await ejecutarPagoAtomico(cliente, entrada)).repetido).toBe(true);
  });

  it("acepta bigint y numeric como texto", async () => {
    const r0 = respuestaOk(false);
    const { cliente } = clienteFalso({
      tablas: { intentos_pago: [intentoFila] },
      rpc: () => ({ data: { ...r0, usdc_micro: "9736882", tasa_aplicada: "3594.5800" }, error: null }),
    });
    const r = await ejecutarPagoAtomico(cliente, entrada);
    expect(r.usdcMicro).toBe(9736882);
    expect(r.tasaAplicada).toBe(3594.58);
  });

  it.each([
    ["de otro dueño", { ...entrada, duenoId: OTRO_DUENO }],
    ["de otra llave", { ...entrada, llaveId: OTRO_DUENO }],
    ["con otro comercio", { ...entrada, comercioLlave: "@otro" }],
    ["con otro QR", { ...entrada, qrTrxid: "TRX-1" }],
    ["inexistente", { ...entrada, intentoId: OTRO_DUENO }],
  ])("un intento %s no llega a la base", async (_n, e) => {
    const { cliente, f } = clienteFalso({
      tablas: { intentos_pago: [intentoFila] },
      rpc: () => ({ data: respuestaOk(false), error: null }),
    });
    const err = await capturar(ejecutarPagoAtomico(cliente, e));
    expect(err).toBeInstanceOf(ErrorPago);
    expect((err as ErrorPago).codigo).toBe("INTENTO_INVALIDO");
    expect(f.llamadasRpc).toHaveLength(0);
  });

  it("rechaza entrada inválida (clave vacía, ids que no son uuid)", async () => {
    const { cliente, f } = clienteFalso({ tablas: { intentos_pago: [intentoFila] } });
    for (const e of [
      { ...entrada, claveIdempotencia: "   " },
      { ...entrada, swapId: "no-uuid" },
      { ...entrada, claveIdempotencia: "x".repeat(201) },
    ]) {
      expect(await capturar(ejecutarPagoAtomico(cliente, e))).toBeInstanceOf(ErrorPago);
    }
    expect(f.llamadasRpc).toHaveLength(0);
  });

  it("una respuesta con forma inesperada o de otro intento es un error, no un pago", async () => {
    const otro = { ...respuestaOk(false), intento_id: OTRO_DUENO };
    for (const data of [{ hola: 1 }, null, otro]) {
      const { cliente } = clienteFalso({ tablas: { intentos_pago: [intentoFila] }, rpc: () => ({ data, error: null }) });
      expect(await capturar(ejecutarPagoAtomico(cliente, entrada, () => {}))).toBeInstanceOf(ErrorAlmacenBelo);
    }
  });
});

// ---------------------------------------------------------------------------
// Almacén y gateway
// ---------------------------------------------------------------------------

describe("crearAlmacenSupabase y crearBeloSupabase", () => {
  it("cotiza leyendo el saldo y guardando un swap nuevo; el pago va por la función SQL", async () => {
    const { cliente, f } = clienteFalso({
      tablas: {
        belo_saldos: [{ dueno_id: DUENO, moneda: "USDC", monto_micro: 20_000_000 }],
        intentos_pago: [intentoFila],
      },
      rpc: () => ({ data: respuestaOk(false), error: null }),
    });
    const belo = crearBeloSupabase(cliente);
    expect(await belo.saldos.obtener(DUENO)).toEqual([{ moneda: "USDC", montoMicro: 20_000_000 }]);
    const swap = await belo.swaps.cotizar({ duenoId: DUENO, llaveId: LLAVE, montoCop: 35_000 });
    expect(f.insertados).toHaveLength(1);
    expect(f.insertados[0]?.tabla).toBe("belo_swaps");
    expect(f.insertados[0]?.fila).toMatchObject({ dueno_id: DUENO, llave_id: LLAVE, monto_cop: 35_000, estado: "cotizado" });
    expect(swap.estado).toBe("cotizado");
    await belo.pagos.ejecutar(entrada);
    expect(f.llamadasRpc).toHaveLength(1);
  });

  it("cotizar con saldo insuficiente lanza SALDO_INSUFICIENTE y no guarda nada", async () => {
    const { cliente, f } = clienteFalso({ tablas: { belo_saldos: [] } });
    const e = await capturar(crearBeloSupabase(cliente).swaps.cotizar({ duenoId: DUENO, llaveId: LLAVE, montoCop: 35_000 }));
    expect((e as ErrorBelo).codigo).toBe("SALDO_INSUFICIENTE");
    expect(f.insertados).toHaveLength(0);
  });

  it("las operaciones que mueven dinero no existen fuera de la función SQL", async () => {
    const { cliente } = clienteFalso();
    const almacen = crearAlmacenSupabase(cliente);
    await almacen.transaccion(async (tx) => {
      await expect(tx.fijarSaldo(DUENO, 0)).rejects.toBeInstanceOf(ErrorAlmacenBelo);
      await expect(tx.obtenerResultado(DUENO, "k")).rejects.toBeInstanceOf(ErrorAlmacenBelo);
      await expect(
        tx.guardarSwap({
          id: SWAP,
          duenoId: DUENO,
          llaveId: LLAVE,
          montoCop: 1,
          usdcMicro: 1,
          tasaReferencia: 1,
          tasaAplicada: 1,
          spread: 0,
          fuenteTasa: "x",
          creadoEn: "",
          venceEn: "",
          estado: "usado",
        }),
      ).rejects.toBeInstanceOf(ErrorAlmacenBelo);
    });
  });

  it("valida las filas: un swap corrupto es un error, no un dato", async () => {
    const { cliente } = clienteFalso({
      tablas: { belo_swaps: [{ id: SWAP, dueno_id: DUENO, monto_cop: "mucho" }] },
    });
    const almacen = crearAlmacenSupabase(cliente, () => {});
    await expect(almacen.transaccion((tx) => tx.obtenerSwap(SWAP))).rejects.toBeInstanceOf(ErrorAlmacenBelo);
  });

  it("lista depósitos en orden", async () => {
    const d = (id: string, creado: string) => ({
      id,
      dueno_id: DUENO,
      metodo: "ACH",
      monto_micro: 1_000_000,
      descripcion: "Depósito ACH",
      creado_en: creado,
    });
    const { cliente } = clienteFalso({
      tablas: { belo_depositos: [d(PAGO, "2026-11-27T10:00:00Z"), d(MOV, "2026-11-26T10:00:00Z")] },
    });
    const lista = await crearBeloSupabase(cliente).depositos.listar(DUENO);
    expect(lista.map((x) => x.id)).toEqual([MOV, PAGO]);
  });
});

// ---------------------------------------------------------------------------
// src/datos/llaves.ts
// ---------------------------------------------------------------------------

function depsDe(c: ClienteBelo, logs: string[] = []): DepsLlaves {
  return { cliente: () => c, log: (m) => logs.push(m) };
}

const llaveFila = {
  id: LLAVE,
  dueno_id: DUENO,
  nombre: "Gloria",
  relacion: "mamá",
  ciudad: "Medellín",
  estado: "activa",
  telegram_chat_id: 123456,
  periodo: "mensual",
  cupo_cop: 800_000,
  tope_pago_cop: 150_000,
  categorias: ["mercado", "salud"],
  max_pagos_dia: 5,
  nota_estado: null,
  creado_en: "2026-11-01T00:00:00+00:00",
};

const mov = (id: string, monto: number, creado: string) => ({
  id,
  llave_id: LLAVE,
  monto_cop: monto,
  usdc_micro: 1_000_000,
  tasa_aplicada: 3594.58,
  costo_conversion_cop: 10,
  comercio_nombre: "TIENDA",
  comercio_ciudad: "MEDELLIN",
  categoria: "mercado",
  comercio_nuevo: false,
  excepcion_id: null,
  creado_en: creado,
});

describe("estadoDeLlave", () => {
  // 28-nov-2026 12:00 UTC = 07:00 en Colombia. Hoy empieza 05:00 UTC; el mes, 1-nov 05:00 UTC.
  const ahora = new Date("2026-11-28T12:00:00Z");
  const tablas = () => ({
    llaves: [llaveFila],
    movimientos: [
      mov("10000000-0000-4000-8000-000000000001", 100_000, "2026-11-01T04:59:59.000Z"), // octubre en Colombia
      mov("10000000-0000-4000-8000-000000000002", 50_000, "2026-11-01T05:00:00.000Z"), // 1-nov 00:00 Colombia
      mov("10000000-0000-4000-8000-000000000003", 35_000, "2026-11-28T04:59:00.000Z"), // ayer en Colombia
      mov("10000000-0000-4000-8000-000000000004", 20_000, "2026-11-28T05:00:00.000Z"), // hoy
      { ...mov("10000000-0000-4000-8000-000000000005", 9_000, "2026-11-28T06:00:00.000Z"), llave_id: OTRO_DUENO },
    ],
    belo_pagos: [
      { llave_id: LLAVE, comercio_llave: "@tienda" },
      { llave_id: LLAVE, comercio_llave: "@tienda" },
      { llave_id: LLAVE, comercio_llave: "@farmacia" },
      { llave_id: OTRO_DUENO, comercio_llave: "@ajeno" },
    ],
  });

  it("suma el gastado del periodo y cuenta los pagos de hoy en hora de Colombia", async () => {
    const { cliente } = clienteFalso({ tablas: tablas() });
    const e = await estadoDeLlave(LLAVE, ahora, depsDe(cliente));
    expect(e).toEqual({
      estado: "activa",
      gastadoPeriodoCop: 105_000,
      pagosHoy: 1,
      comerciosPagados: ["@tienda", "@farmacia"],
    });
  });

  it("periodo semanal: desde el lunes 00:00 de Colombia", async () => {
    const t = tablas();
    t.llaves = [{ ...llaveFila, periodo: "semanal" }];
    const { cliente } = clienteFalso({ tablas: t });
    // Lunes 23-nov 05:00 UTC: solo cuentan los dos movimientos del 28.
    const e = await estadoDeLlave(LLAVE, ahora, depsDe(cliente));
    expect(e.gastadoPeriodoCop).toBe(55_000);
  });

  it("fila corrupta (monto negativo) → error, nunca un estado con datos falsos", async () => {
    const t = tablas();
    t.movimientos.push(mov("10000000-0000-4000-8000-000000000009", -5, "2026-11-28T07:00:00.000Z"));
    const logs: string[] = [];
    const { cliente } = clienteFalso({ tablas: t });
    await expect(estadoDeLlave(LLAVE, ahora, depsDe(cliente, logs))).rejects.toThrow(/inválidos/);
    expect(logs.join(" ")).toContain("monto_cop");
    expect(logs.join(" ")).not.toContain("-5");
  });

  it("llave inexistente o error de base → error legible", async () => {
    const { cliente } = clienteFalso({ tablas: { llaves: [] } });
    await expect(estadoDeLlave(LLAVE, ahora, depsDe(cliente))).rejects.toThrow(/no existe/);
    const { cliente: c2 } = clienteFalso({ tablas: tablas(), errores: { movimientos: { code: "57014", message: "x" } } });
    await expect(estadoDeLlave(LLAVE, ahora, depsDe(c2))).rejects.toThrow(/No se pudieron leer/);
  });
});

describe("lecturas de llaves", () => {
  it("llavePorChat y llavePorId", async () => {
    const { cliente } = clienteFalso({ tablas: { llaves: [llaveFila] } });
    expect((await llavePorChat(123456, depsDe(cliente)))?.id).toBe(LLAVE);
    expect(await llavePorChat(999, depsDe(cliente))).toBeNull();
    expect((await llavePorId(LLAVE, depsDe(cliente)))?.nombre).toBe("Gloria");
    expect(await llavePorId("no-uuid", depsDe(cliente))).toBeNull();
  });

  it("una llave con reglas corruptas no se devuelve", async () => {
    const { cliente } = clienteFalso({ tablas: { llaves: [{ ...llaveFila, cupo_cop: null }] } });
    await expect(llavePorId(LLAVE, depsDe(cliente))).rejects.toThrow(/inválidos/);
  });

  it("ultimosMovimientos: de esa llave, del más reciente, con límite", async () => {
    const { cliente } = clienteFalso({
      tablas: {
        movimientos: [
          mov("10000000-0000-4000-8000-000000000001", 1_000, "2026-11-26T10:00:00Z"),
          mov("10000000-0000-4000-8000-000000000002", 2_000, "2026-11-28T10:00:00Z"),
          mov("10000000-0000-4000-8000-000000000003", 3_000, "2026-11-27T10:00:00Z"),
          { ...mov("10000000-0000-4000-8000-000000000004", 4_000, "2026-11-29T10:00:00Z"), llave_id: OTRO_DUENO },
        ],
      },
    });
    const r = await ultimosMovimientos(LLAVE, 2, depsDe(cliente));
    expect(r.map((m) => m.montoCop)).toEqual([2_000, 3_000]);
    await expect(ultimosMovimientos(LLAVE, 0, depsDe(cliente))).rejects.toThrow();
  });
});

describe("evaluarConRegistro", () => {
  const reglas: Reglas = { periodo: "mensual", cupoCop: 800_000, topePagoCop: 150_000, categorias: ["mercado"], maxPagosDia: 5 };
  const estado: EstadoLlave = { estado: "activa", gastadoPeriodoCop: 0, pagosHoy: 0, comerciosPagados: [] };
  const pago = { montoCop: 35_000, categoria: "mercado" as const, comercioLlave: "@tienda" };

  it("con datos válidos devuelve lo mismo que evaluar y no registra nada", () => {
    const logs: string[] = [];
    expect(evaluarConRegistro(reglas, estado, pago, undefined, (m) => logs.push(m)).tipo).toBe("permitido");
    expect(logs).toHaveLength(0);
  });

  it("datos inválidos → datos_invalidos y registra los campos, no los valores", () => {
    const logs: string[] = [];
    const d = evaluarConRegistro(
      { ...reglas, cupoCop: Number.NaN },
      { ...estado, pagosHoy: -3 },
      pago,
      undefined,
      (m) => logs.push(m),
    );
    expect(d).toEqual({ tipo: "bloqueado", motivos: ["datos_invalidos"] });
    expect(logs).toHaveLength(1);
    expect(logs[0]).toContain("reglas(cupoCop)");
    expect(logs[0]).toContain("estado(pagosHoy)");
    expect(logs[0]).not.toContain("-3");
  });

  it("el bloqueo normal (llave congelada) no se registra como fallo", () => {
    const logs: string[] = [];
    const d = evaluarConRegistro(reglas, { ...estado, estado: "congelada" }, pago, undefined, (m) => logs.push(m));
    expect(d).toEqual({ tipo: "bloqueado", motivos: ["llave_congelada"] });
    expect(logs).toHaveLength(0);
  });
});
