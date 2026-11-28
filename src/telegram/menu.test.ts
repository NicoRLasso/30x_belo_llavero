import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Llave } from "@/datos/llaves";
import type { ContextoBot, DepsBot } from "./contexto";

vi.mock("server-only", () => ({}));

const { manejarCallbackMenu } = await import("./manejadores/callback-menu");
const { manejarTexto } = await import("./manejadores/texto");
const { enviarMenu } = await import("./menu");

type Fila = Record<string, unknown>;
type Tablas = Record<string, Fila[]>;

/** Base falsa mínima: eq, gte, order, limit, range, maybeSingle, insert. Falla si `fallar`. */
function baseFalsa(tablas: Tablas, opc: { fallar?: boolean } = {}) {
  return {
    from(tabla: string) {
      let filas = [...(tablas[tabla] ?? [])];
      let contar = false;
      const resultado = () =>
        opc.fallar
          ? { data: null, error: { code: "XX000", message: "detalle interno secreto" }, count: null }
          : { data: filas, error: null, count: contar ? filas.length : null };
      const b: Record<string, unknown> = {
        select(_c: string, o?: { count?: string }) {
          contar = o?.count === "exact";
          return b;
        },
        eq(col: string, v: unknown) {
          filas = filas.filter((f) => f[col] === v);
          return b;
        },
        gte(col: string, v: string) {
          filas = filas.filter((f) => String(f[col]) >= v);
          return b;
        },
        order() {
          filas = [...filas].sort((x, y) => String(y.creado_en).localeCompare(String(x.creado_en)));
          return b;
        },
        limit(n: number) {
          filas = filas.slice(0, n);
          return b;
        },
        range(a: number, z: number) {
          filas = filas.slice(a, z + 1);
          return b;
        },
        maybeSingle() {
          const r = resultado();
          return Promise.resolve({ ...r, data: opc.fallar ? null : (filas[0] ?? null) });
        },
        insert(f: Fila) {
          if (!opc.fallar) (tablas[tabla] ??= []).push(f);
          return Promise.resolve({ error: opc.fallar ? { code: "XX000" } : null });
        },
        then(ok: (r: unknown) => unknown, ko?: (e: unknown) => unknown) {
          return Promise.resolve(resultado()).then(ok, ko);
        },
      };
      return b;
    },
  };
}

const AHORA = new Date("2026-11-28T15:00:00Z");
const GLORIA_ID = "11111111-1111-4111-8111-111111111111";
const MARTA_ID = "33333333-3333-4333-8333-333333333333";
const DUENO_ID = "22222222-2222-4222-8222-222222222222";

function llave(sobre: Partial<Llave> = {}): Llave {
  return {
    id: GLORIA_ID,
    dueno_id: DUENO_ID,
    nombre: "Gloria",
    relacion: "madre",
    ciudad: "Bogotá",
    estado: "activa",
    telegram_chat_id: 990000001,
    periodo: "mensual",
    cupo_cop: 800_000,
    tope_pago_cop: 150_000,
    categorias: ["mercado", "salud", "servicios", "transporte"],
    max_pagos_dia: 5,
    nota_estado: null,
    creado_en: "2026-11-01T00:00:00Z",
    ...sobre,
  };
}

function mov(id: string, llaveId: string, monto: number, creado: string, comercio: string): Fila {
  return {
    id,
    llave_id: llaveId,
    monto_cop: monto,
    usdc_micro: monto * 100,
    tasa_aplicada: 4000,
    costo_conversion_cop: 0,
    comercio_nombre: comercio,
    comercio_ciudad: "Bogotá",
    categoria: "mercado",
    comercio_nuevo: false,
    excepcion_id: null,
    creado_en: creado,
  };
}

const U = (n: number) => `aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12, "0")}`;

function tablasSembradas(): Tablas & { auditoria: Fila[] } {
  return {
    duenos: [{ id: DUENO_ID, nombre: "Camilo Ríos" }],
    llaves: [
      { id: GLORIA_ID, estado: "activa", periodo: "mensual" },
      { id: MARTA_ID, estado: "activa", periodo: "semanal" },
    ],
    movimientos: [
      mov(U(1), GLORIA_ID, 200_000, "2026-11-10T15:00:00Z", "SUPERMERCADO EL SOL"),
      mov(U(2), GLORIA_ID, 137_000, "2026-11-20T15:00:00Z", "DROGUERIA CENTRO"),
      mov(U(3), GLORIA_ID, 35_000, "2026-11-27T15:00:00Z", "TIENDA DON JOSE"),
      // Otra llave: nunca debe aparecer en el chat de Gloria.
      mov(U(4), MARTA_ID, 99_000, "2026-11-27T16:00:00Z", "COMERCIO DE MARTA"),
      // Mes anterior: no cuenta para el gastado.
      mov(U(5), GLORIA_ID, 50_000, "2026-10-15T15:00:00Z", "TIENDA VIEJA"),
    ],
    belo_pagos: [],
    auditoria: [],
  };
}

function armar(tablas: Tablas, opc: { fallar?: boolean } = {}) {
  const enviar = vi.fn(async () => ({ messageId: 1 }));
  const responderCallback = vi.fn(async () => true);
  const deps = {
    telegram: { enviar, editar: vi.fn(), responderCallback },
    ahora: () => AHORA,
    db: baseFalsa(tablas, opc),
  } as unknown as DepsBot;
  return { deps, enviar, responderCallback };
}

function ctxCallback(datos: string, l: Llave | null = llave()): ContextoBot {
  return {
    chatId: 990000001,
    llave: l,
    texto: null,
    callback: { id: "cb1", data: `menu:${datos}`, from: { id: 990000001 } },
    datosCallback: datos,
  } as unknown as ContextoBot;
}

function ctxTexto(texto: string | null, l: Llave | null = llave()): ContextoBot {
  return { chatId: 990000001, llave: l, texto, callback: null, datosCallback: null } as unknown as ContextoBot;
}

const textoEnviado = (enviar: ReturnType<typeof vi.fn>, i = 0) => (enviar.mock.calls[i] as unknown as [number, string])[1];

describe("menu:cupo", () => {
  it("Gloria con la semilla: $428.000 de $800.000 este mes, tope y categorías", async () => {
    const t = tablasSembradas();
    const { deps, enviar, responderCallback } = armar(t);
    await manejarCallbackMenu(ctxCallback("cupo"), deps);
    expect(responderCallback).toHaveBeenCalledWith("cb1");
    expect(textoEnviado(enviar)).toBe(
      "Te quedan $428.000 de $800.000 este mes. Tope por pago: $150.000. Puedes pagar en: Mercado, Salud, Servicios y Transporte.",
    );
    expect(t.auditoria).toHaveLength(1);
    expect(t.auditoria[0]).toMatchObject({ evento: "menu_cupo", actor: "sistema", llave_id: GLORIA_ID, dueno_id: DUENO_ID });
  });

  it("llave semanal: dice 'esta semana'", async () => {
    const t = tablasSembradas();
    t.movimientos = [mov(U(9), MARTA_ID, 20_000, "2026-11-24T15:00:00Z", "PANADERIA")];
    const { deps, enviar } = armar(t);
    const marta = llave({ id: MARTA_ID, nombre: "Tía Marta", periodo: "semanal", cupo_cop: 100_000, tope_pago_cop: 50_000, categorias: ["mercado"] });
    await manejarCallbackMenu(ctxCallback("cupo", marta), deps);
    expect(textoEnviado(enviar)).toBe(
      "Te quedan $80.000 de $100.000 esta semana. Tope por pago: $50.000. Puedes pagar en: Mercado.",
    );
  });

  it("llave congelada: explica que está congelada y con quién hablar; no dice que puede pagar", async () => {
    const t = tablasSembradas();
    t.llaves = [{ id: GLORIA_ID, estado: "congelada", periodo: "mensual" }];
    const { deps, enviar } = armar(t);
    await manejarCallbackMenu(ctxCallback("cupo", llave({ estado: "congelada" })), deps);
    const texto = textoEnviado(enviar);
    expect(texto.startsWith("Tu llave está congelada. Habla con Camilo.")).toBe(true);
    expect(texto).not.toContain("Puedes pagar");
  });

  it("gastado mayor que el cupo: el restante no es negativo", async () => {
    const t = tablasSembradas();
    t.movimientos = [mov(U(8), GLORIA_ID, 900_000, "2026-11-20T15:00:00Z", "X")];
    const { deps, enviar } = armar(t);
    await manejarCallbackMenu(ctxCallback("cupo"), deps);
    expect(textoEnviado(enviar)).toContain("Te quedan $0 de $800.000");
  });

  it("fallo al leer la base: mensaje genérico, sin datos internos ni auditoría", async () => {
    const t = tablasSembradas();
    const { deps, enviar } = armar(t, { fallar: true });
    await manejarCallbackMenu(ctxCallback("cupo"), deps);
    expect(textoEnviado(enviar)).toBe("No pude consultar eso ahora. Intenta de nuevo en un momento.");
    expect(JSON.stringify(enviar.mock.calls)).not.toMatch(/secreto|XX000/);
    expect(t.auditoria).toHaveLength(0);
  });
});

describe("menu:pagos", () => {
  it("solo los movimientos de la llave del chat, del más reciente al más antiguo", async () => {
    const t = tablasSembradas();
    const { deps, enviar } = armar(t);
    await manejarCallbackMenu(ctxCallback("pagos"), deps);
    expect(textoEnviado(enviar)).toBe(
      [
        "Tus últimos pagos:",
        '27 nov · Tienda Don Jose · $35.000',
        '20 nov · Drogueria Centro · $137.000',
        '10 nov · Supermercado El Sol · $200.000',
        '15 oct · Tienda Vieja · $50.000',
      ].join("\n"),
    );
    expect(textoEnviado(enviar)).not.toContain("MARTA");
    expect(t.auditoria[0]).toMatchObject({ evento: "menu_pagos" });
  });

  it("máximo 5 pagos", async () => {
    const t = tablasSembradas();
    t.movimientos = Array.from({ length: 8 }, (_, i) =>
      mov(U(20 + i), GLORIA_ID, 10_000 + i, `2026-11-${10 + i}T15:00:00Z`, `C${i}`),
    );
    const { deps, enviar } = armar(t);
    await manejarCallbackMenu(ctxCallback("pagos"), deps);
    expect(textoEnviado(enviar).split("\n")).toHaveLength(6);
  });

  it("sin pagos: mensaje de vacío", async () => {
    const t = tablasSembradas();
    t.movimientos = [mov(U(4), MARTA_ID, 99_000, "2026-11-27T16:00:00Z", "COMERCIO DE MARTA")];
    const { deps, enviar } = armar(t);
    await manejarCallbackMenu(ctxCallback("pagos"), deps);
    expect(textoEnviado(enviar)).toBe("Todavía no tienes pagos.");
  });

  it("nombres de comercio con comillas o saltos de línea no rompen el formato", async () => {
    const t = tablasSembradas();
    t.movimientos = [mov(U(7), GLORIA_ID, 1_000, "2026-11-27T15:00:00Z", 'TIENDA "X"\nLINEA')];
    const { deps, enviar } = armar(t);
    await manejarCallbackMenu(ctxCallback("pagos"), deps);
    expect(textoEnviado(enviar).split("\n")).toEqual(["Tus últimos pagos:", "27 nov · Tienda Xlinea · $1.000"]);
  });

  it("fallo de la base: mensaje genérico", async () => {
    const { deps, enviar } = armar(tablasSembradas(), { fallar: true });
    await manejarCallbackMenu(ctxCallback("pagos"), deps);
    expect(textoEnviado(enviar)).toBe("No pude consultar eso ahora. Intenta de nuevo en un momento.");
  });
});

describe("menu:ayuda", () => {
  it("texto fijo con cómo pagar, confirmación, permiso y reglas del dueño", async () => {
    const t = tablasSembradas();
    const { deps, enviar } = armar(t);
    await manejarCallbackMenu(ctxCallback("ayuda"), deps);
    const texto = textoEnviado(enviar);
    expect(texto).toBe(
      "Así pagas con tu llave:\n" +
        "1. Tómale una foto al QR del comercio y mándamela aquí.\n" +
        "2. Si el QR no trae el valor, te pregunto cuánto es: escríbelo, por ejemplo 18500 o 18 mil.\n" +
        "3. Revisa el comercio y el valor, y toca Pagar.\n" +
        "Si un pago no te cabe, te ayudo a pedirle permiso a Camilo. Las reglas de tu llave solo las cambia Camilo.\n" +
        "También puedes escribir /cupo, /pagos o /ayuda.",
    );
    expect(t.auditoria[0]).toMatchObject({ evento: "menu_ayuda" });
  });
});

describe("opciones inválidas", () => {
  it.each(["", "desconocida", "cupo:otra", "../cupo", "CUPO", "pagar"])("menu:%j se ignora, solo se responde el callback", async (op) => {
    const t = tablasSembradas();
    const { deps, enviar, responderCallback } = armar(t);
    await manejarCallbackMenu(ctxCallback(op), deps);
    expect(responderCallback).toHaveBeenCalledTimes(1);
    expect(enviar).not.toHaveBeenCalled();
    expect(t.auditoria).toHaveLength(0);
  });

  it("un fallo al responder el callback no corta el flujo", async () => {
    const { deps, enviar, responderCallback } = armar(tablasSembradas());
    responderCallback.mockResolvedValue(false);
    await manejarCallbackMenu(ctxCallback("ayuda"), deps);
    expect(enviar).toHaveBeenCalledTimes(1);
  });
});

describe("botones y datos de la llave", () => {
  it("los botones usan solo menu:cupo, menu:pagos y menu:ayuda; sin parse_mode", async () => {
    const { deps, enviar } = armar(tablasSembradas());
    await enviarMenu(ctxTexto("hola"), deps);
    const [, texto, botones] = enviar.mock.calls[0] as unknown as [number, string, { texto: string; datos: string }[][]];
    expect(texto).toBe("Elige una opción:");
    expect(botones.flat()).toEqual([
      { texto: "¿Cuánto me queda?", datos: "menu:cupo" },
      { texto: "Mis pagos", datos: "menu:pagos" },
      { texto: "Ayuda", datos: "menu:ayuda" },
    ]);
    expect((enviar.mock.calls[0] as unknown[]).length).toBe(3);
  });

  it("ninguna respuesta contiene el saldo en USDC del dueño", async () => {
    const t = tablasSembradas();
    t.belo_saldos = [{ dueno_id: DUENO_ID, monto_micro: 987_654_321 }];
    const { deps, enviar } = armar(t);
    for (const op of ["cupo", "pagos", "ayuda"]) await manejarCallbackMenu(ctxCallback(op), deps);
    await manejarTexto(ctxTexto("asdf"), deps);
    const todo = JSON.stringify(enviar.mock.calls);
    expect(todo).not.toMatch(/USDC|987/);
  });
});

describe("texto libre", () => {
  it.each([
    ["Cuánto me queda?", "Te quedan $428.000"],
    ["mis pagos", "Tus últimos pagos:"],
    ["SALDO", "Te quedan $428.000"],
  ])("%j responde la consulta", async (texto, esperado) => {
    const { deps, enviar } = armar(tablasSembradas());
    await manejarTexto(ctxTexto(texto), deps);
    expect(textoEnviado(enviar)).toContain(esperado);
  });

  it("'hola' muestra el menú sin el aviso de que no entendió", async () => {
    const { deps, enviar } = armar(tablasSembradas());
    await manejarTexto(ctxTexto("hola"), deps);
    expect(textoEnviado(enviar)).toBe("Elige una opción:");
  });

  it.each([
    ["asdf"],
    [null],
    ["   "],
    ["a".repeat(5000)],
    ["*_`[](){}~>#+-=|.!\\<b>x</b>"],
    ["quiero pagar 50000 a la tienda"],
  ])("texto %j: 'No te entendí bien' y menú, sin error", async (texto) => {
    const t = tablasSembradas();
    const { deps, enviar } = armar(t);
    await manejarTexto(ctxTexto(texto), deps);
    expect(enviar).toHaveBeenCalledTimes(1);
    expect(enviar.mock.calls[0]).toEqual([990000001, "No te entendí bien. Elige una opción:", expect.any(Array)]);
    // S-134: queda un único evento, sin el texto de la persona.
    expect(t.auditoria).toHaveLength(1);
    expect(t.auditoria[0]).toMatchObject({ evento: "texto_no_entendido", datos: {} });
  });

  it("el texto del usuario nunca se repite en la respuesta", async () => {
    const { deps, enviar } = armar(tablasSembradas());
    await manejarTexto(ctxTexto("<b>secreto-raro</b>"), deps);
    expect(JSON.stringify(enviar.mock.calls)).not.toContain("secreto-raro");
  });

  it("la consulta por texto se audita con origen texto", async () => {
    const t = tablasSembradas();
    const { deps } = armar(t);
    await manejarTexto(ctxTexto("cuánto me queda"), deps);
    expect(t.auditoria[0]).toMatchObject({ evento: "menu_cupo", actor: "sistema", datos: { origen: "texto" } });
  });
});

describe("aislamiento del menú", () => {
  const DIR = import.meta.dirname;
  const archivos = [
    "menu.ts",
    "intencion-basica.ts",
    "plantillas/menu.ts",
    "manejadores/callback-menu.ts",
    "manejadores/texto.ts",
  ];

  function especificadores(codigo: string): string[] {
    const r: string[] = [];
    for (const m of codigo.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*|\bimport\s+)['"]([^'"]+)['"]/g)) {
      if (m[1]) r.push(m[1]);
    }
    return r;
  }

  it("ningún archivo importa pagos, belo, excepciones ni src/ia", () => {
    const infracciones: string[] = [];
    for (const a of archivos) {
      for (const esp of especificadores(readFileSync(join(DIR, a), "utf8"))) {
        if (/(^|\/)(pagos|belo|ia|excepciones)(\/|$)/.test(esp)) infracciones.push(`${a}: ${esp}`);
      }
    }
    expect(infracciones).toEqual([]);
  });

  it("los archivos existen", () => {
    expect(readdirSync(DIR)).toEqual(expect.arrayContaining(["menu.ts", "intencion-basica.ts"]));
  });
});

beforeEach(() => vi.clearAllMocks());
