import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BaseFalsa } from "@/panel/testing/base-falsa";

const sitio = vi.hoisted(() => ({
  base: null as unknown,
  sesion: null as { duenoId: string } | null,
}));

vi.mock("server-only", () => ({}));
vi.mock("@/auth/servidor", () => {
  class NoAutorizado extends Error {}
  return {
    NoAutorizado,
    exigirDueno: async () => {
      if (!sitio.sesion) throw new NoAutorizado();
      return sitio.sesion;
    },
    crearClienteSesion: async () => sitio.base,
  };
});
vi.mock("@/datos/admin", () => ({ crearClienteAdmin: () => sitio.base }));

import { hashDeToken } from "@/vinculacion/invitaciones";
import { GET as leerEstado } from "@/app/api/panel/estado/route";
import { POST as postEstado } from "./[id]/estado/route";
import { POST as postInvitacion } from "./[id]/invitacion/route";
import { POST as postReglas } from "./[id]/reglas/route";

const APP = "http://localhost:3999";
const DUENO = "a0000000-0000-4000-8000-00000000000a";
const OTRO = "d0000000-0000-4000-8000-00000000000d";
const GLORIA = "c0000000-0000-4000-8000-0000000000c1";
const AJENA = "c0000000-0000-4000-8000-0000000000c2";
const NO_EXISTE = "c0000000-0000-4000-8000-0000000000c3";

const REGLAS_OK = {
  periodo: "mensual",
  cupoCop: 800_000,
  topePagoCop: 200_000,
  categorias: ["mercado", "salud"],
  maxPagosDia: 5,
};

function fila(id: string, dueno: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    dueno_id: dueno,
    nombre: "Gloria",
    relacion: "mamá",
    ciudad: "Bogotá",
    estado: "activa",
    telegram_chat_id: 123456,
    periodo: "mensual",
    cupo_cop: 800_000,
    tope_pago_cop: 150_000,
    categorias: ["mercado"],
    max_pagos_dia: 3,
    nota_estado: null,
    ...extra,
  };
}

let base: BaseFalsa;

beforeEach(() => {
  base = new BaseFalsa();
  base.tablas.llaves = [fila(GLORIA, DUENO), fila(AJENA, OTRO, { nombre: "Ajena" })];
  sitio.base = base;
  sitio.sesion = { duenoId: DUENO };
  vi.stubEnv("APP_URL", APP);
  vi.stubEnv("TELEGRAM_BOT_USERNAME", "llavero_bot");
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

function pedir(ruta: string, cuerpo: unknown, cabeceras: Record<string, string> = {}): Request {
  return new Request(`${APP}/api/panel/llaves/x/${ruta}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...cabeceras },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
}
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const llaveEnBase = (id: string) => base.tablas.llaves?.find((l) => l.id === id);

describe("POST reglas", () => {
  it("guarda reglas válidas, las refleja en la base y deja auditoría", async () => {
    const r = await postReglas(pedir("reglas", REGLAS_OK), ctx(GLORIA));
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toContain("no-store");
    const l = llaveEnBase(GLORIA);
    expect(l).toMatchObject({ cupo_cop: 800_000, tope_pago_cop: 200_000, max_pagos_dia: 5, categorias: ["mercado", "salud"] });
    const [a] = base.tablas.auditoria ?? [];
    expect(a).toMatchObject({ actor: "dueno", evento: "reglas_cambiadas", llave_id: GLORIA, dueno_id: DUENO });
    expect(JSON.stringify(a)).toContain("150000");
  });

  it("acepta cambiar el periodo y unifica categorías repetidas", async () => {
    const r = await postReglas(
      pedir("reglas", { ...REGLAS_OK, periodo: "semanal", categorias: ["mercado", "mercado"] }),
      ctx(GLORIA),
    );
    expect(r.status).toBe(200);
    expect(llaveEnBase(GLORIA)).toMatchObject({ periodo: "semanal", categorias: ["mercado"] });
  });

  const INVALIDOS: Array<[string, Record<string, unknown>, string]> = [
    ["cupo negativo", { cupoCop: -1 }, "cupoCop"],
    ["cupo 0", { cupoCop: 0 }, "cupoCop"],
    ["cupo bajo el mínimo", { cupoCop: 9_999, topePagoCop: 5_000 }, "cupoCop"],
    ["cupo decimal", { cupoCop: 800_000.5 }, "cupoCop"],
    ["cupo en texto", { cupoCop: "800000" }, "cupoCop"],
    ["cupo por encima del máximo", { cupoCop: 5_000_001 }, "cupoCop"],
    ["tope mayor que el cupo", { cupoCop: 800_000, topePagoCop: 900_000 }, "topePagoCop"],
    ["tope negativo", { topePagoCop: -5 }, "topePagoCop"],
    ["tope decimal", { topePagoCop: 1_000.25 }, "topePagoCop"],
    ["tope sobre el máximo por transacción", { cupoCop: 5_000_000, topePagoCop: 12_110_001 }, "topePagoCop"],
    ["tope ausente", { topePagoCop: undefined }, "topePagoCop"],
    ["sin categorías", { categorias: [] }, "categorias"],
    ["categoría inexistente", { categorias: ["mercado", "joyas"] }, "categorias"],
    ["sin_categoria", { categorias: ["sin_categoria"] }, "categorias"],
    ["categorías que no son lista", { categorias: "mercado" }, "categorias"],
    ["periodo inexistente", { periodo: "diario" }, "periodo"],
    ["pagos por día 0", { maxPagosDia: 0 }, "maxPagosDia"],
    ["pagos por día 21", { maxPagosDia: 21 }, "maxPagosDia"],
    ["pagos por día decimal", { maxPagosDia: 2.5 }, "maxPagosDia"],
    ["pagos por día en texto", { maxPagosDia: "cinco" }, "maxPagosDia"],
  ];

  it.each(INVALIDOS)("rechaza %s con 400, error por campo y sin cambios", async (_n, cambio, campo) => {
    const antes = JSON.stringify(base.tablas.llaves);
    const r = await postReglas(pedir("reglas", { ...REGLAS_OK, ...cambio }), ctx(GLORIA));
    expect(r.status).toBe(400);
    const cuerpo = (await r.json()) as { ok: boolean; errores: Record<string, string> };
    expect(cuerpo.ok).toBe(false);
    expect(Object.keys(cuerpo.errores)).toContain(campo);
    expect(JSON.stringify(base.tablas.llaves)).toBe(antes);
    expect(base.escrituras).toEqual({});
  });

  it("el ejemplo de la spec (tope 900.000 con cupo 800.000) da 400", async () => {
    const r = await postReglas(pedir("reglas", { ...REGLAS_OK, topePagoCop: 900_000 }), ctx(GLORIA));
    expect(r.status).toBe(400);
  });

  it("rechaza un cuerpo que no es JSON o no es un objeto", async () => {
    const mal = new Request(`${APP}/x`, { method: "POST", body: "{no es json" });
    expect((await postReglas(mal, ctx(GLORIA))).status).toBe(400);
    expect((await postReglas(pedir("reglas", [1, 2]), ctx(GLORIA))).status).toBe(400);
    expect((await postReglas(pedir("reglas", null), ctx(GLORIA))).status).toBe(400);
    expect(base.escrituras).toEqual({});
  });
});

describe("aislamiento entre espacios", () => {
  it("una llave ajena responde 404 en reglas, estado e invitación, sin efecto", async () => {
    const antes = JSON.stringify(base.tablas.llaves);
    const r1 = await postReglas(pedir("reglas", REGLAS_OK), ctx(AJENA));
    const r2 = await postEstado(pedir("estado", { estado: "congelada" }), ctx(AJENA));
    const r3 = await postInvitacion(pedir("invitacion", undefined), ctx(AJENA));
    expect([r1.status, r2.status, r3.status]).toEqual([404, 404, 404]);
    expect(JSON.stringify(base.tablas.llaves)).toBe(antes);
    expect(base.tablas.invitaciones).toEqual([]);
    expect(base.tablas.auditoria).toEqual([]);
  });

  it("la respuesta es idéntica a la de una llave que no existe y a un id mal formado", async () => {
    const ajena = await postReglas(pedir("reglas", REGLAS_OK), ctx(AJENA));
    const noExiste = await postReglas(pedir("reglas", REGLAS_OK), ctx(NO_EXISTE));
    const malo = await postReglas(pedir("reglas", REGLAS_OK), ctx("no-es-uuid"));
    expect(ajena.status).toBe(404);
    expect(noExiste.status).toBe(404);
    expect(malo.status).toBe(404);
    const t = await ajena.text();
    expect(await noExiste.text()).toBe(t);
    expect(await malo.text()).toBe(t);
  });

  it("una llave ajena con cuerpo inválido sigue siendo 404, no 400", async () => {
    const r = await postReglas(pedir("reglas", { cupoCop: -1 }), ctx(AJENA));
    expect(r.status).toBe(404);
  });
});

describe("sin sesión y origen", () => {
  it("sin sesión las tres rutas responden 401 y no tocan la base", async () => {
    sitio.sesion = null;
    const rs = [
      await postReglas(pedir("reglas", REGLAS_OK), ctx(GLORIA)),
      await postEstado(pedir("estado", { estado: "congelada" }), ctx(GLORIA)),
      await postInvitacion(pedir("invitacion", undefined), ctx(GLORIA)),
    ];
    expect(rs.map((r) => r.status)).toEqual([401, 401, 401]);
    expect(base.escrituras).toEqual({});
  });

  it("un Origin ajeno responde 403 sin cambios; el propio y la ausencia de Origin pasan", async () => {
    const h = { Origin: "https://sitio-malo.example" };
    const rs = [
      await postReglas(pedir("reglas", REGLAS_OK, h), ctx(GLORIA)),
      await postEstado(pedir("estado", { estado: "congelada" }, h), ctx(GLORIA)),
      await postInvitacion(pedir("invitacion", undefined, h), ctx(GLORIA)),
    ];
    expect(rs.map((r) => r.status)).toEqual([403, 403, 403]);
    expect(base.escrituras).toEqual({});
    const propio = await postReglas(pedir("reglas", REGLAS_OK, { Origin: APP }), ctx(GLORIA));
    expect(propio.status).toBe(200);
  });
});

describe("POST estado", () => {
  it("congelar dos veces es idempotente y audita una sola vez", async () => {
    const a = (await (await postEstado(pedir("estado", { estado: "congelada" }), ctx(GLORIA))).json()) as Record<string, unknown>;
    const b = (await (await postEstado(pedir("estado", { estado: "congelada" }), ctx(GLORIA))).json()) as Record<string, unknown>;
    expect(a).toMatchObject({ ok: true, estado: "congelada", cambio: true });
    expect(b).toMatchObject({ ok: true, estado: "congelada", cambio: false });
    expect(llaveEnBase(GLORIA)?.estado).toBe("congelada");
    expect(base.tablas.auditoria?.map((x) => x.evento)).toEqual(["llave_congelada"]);
  });

  it("descongelar dos veces con chat deja la llave activa", async () => {
    await postEstado(pedir("estado", { estado: "congelada" }), ctx(GLORIA));
    const a = (await (await postEstado(pedir("estado", { estado: "activa" }), ctx(GLORIA))).json()) as Record<string, unknown>;
    const b = (await (await postEstado(pedir("estado", { estado: "activa" }), ctx(GLORIA))).json()) as Record<string, unknown>;
    expect(a).toMatchObject({ estado: "activa", cambio: true });
    expect(b).toMatchObject({ estado: "activa", cambio: false });
    expect(llaveEnBase(GLORIA)?.estado).toBe("activa");
  });

  it("una llave invitada (sin chat) se puede congelar, pero al descongelar vuelve a invitada", async () => {
    base.tablas.llaves = [fila(GLORIA, DUENO, { estado: "invitada", telegram_chat_id: null })];
    const c = (await (await postEstado(pedir("estado", { estado: "congelada" }), ctx(GLORIA))).json()) as Record<string, unknown>;
    expect(c).toMatchObject({ estado: "congelada" });
    const d = (await (await postEstado(pedir("estado", { estado: "activa" }), ctx(GLORIA))).json()) as Record<string, unknown>;
    const e = (await (await postEstado(pedir("estado", { estado: "activa" }), ctx(GLORIA))).json()) as Record<string, unknown>;
    expect(d).toMatchObject({ estado: "invitada", cambio: true });
    expect(e).toMatchObject({ estado: "invitada", cambio: false });
    expect(llaveEnBase(GLORIA)?.estado).toBe("invitada");
  });

  it("descongelar una llave que no estaba congelada no cambia nada", async () => {
    const r = (await (await postEstado(pedir("estado", { estado: "activa" }), ctx(GLORIA))).json()) as Record<string, unknown>;
    expect(r).toMatchObject({ estado: "activa", cambio: false });
    expect(base.escrituras).toEqual({});
  });

  it("rechaza estados que no son congelada ni activa", async () => {
    for (const estado of ["invitada", "borrada", 1, null]) {
      const r = await postEstado(pedir("estado", { estado }), ctx(GLORIA));
      expect(r.status).toBe(400);
    }
    expect((await postEstado(pedir("estado", undefined), ctx(GLORIA))).status).toBe(400);
    expect(llaveEnBase(GLORIA)?.estado).toBe("activa");
  });
});

describe("POST invitacion", () => {
  const FORMA = /^https:\/\/t\.me\/llavero_bot\?start=([A-Za-z0-9_-]{43})$/;

  it("devuelve el enlace con token de 43 caracteres, sin guardarlo en claro ni auditarlo", async () => {
    const r = await postInvitacion(pedir("invitacion", undefined), ctx(GLORIA));
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toContain("no-store");
    const { enlace, expiraEn } = (await r.json()) as { enlace: string; expiraEn: string };
    const m = FORMA.exec(enlace);
    expect(m).not.toBeNull();
    const token = m?.[1] ?? "";
    expect(Number.isNaN(Date.parse(expiraEn))).toBe(false);
    // En la base solo el hash; en la auditoría ni el token ni el hash.
    expect(JSON.stringify(base.tablas.invitaciones)).not.toContain(token);
    expect(base.hashVigente(hashDeToken(token))).toBe(true);
    const auditoria = JSON.stringify(base.tablas.auditoria);
    expect(auditoria).toContain("invitacion_creada");
    expect(auditoria).not.toContain(token);
    expect(auditoria).not.toContain(hashDeToken(token));
    expect(auditoria).not.toContain("t.me");
    const registros = JSON.stringify(vi.mocked(console.error).mock.calls);
    expect(registros).not.toContain(token);
  });

  it("GET /api/panel/estado no expone el enlace, el token ni su hash", async () => {
    const r = await postInvitacion(pedir("invitacion", undefined), ctx(GLORIA));
    const { enlace } = (await r.json()) as { enlace: string };
    const token = FORMA.exec(enlace)?.[1] ?? "";
    const e = await leerEstado();
    expect(e.status).toBe(200);
    const texto = await e.text();
    expect(texto).not.toContain(token);
    expect(texto).not.toContain(hashDeToken(token));
    expect(texto).not.toContain("t.me");
    expect(texto).not.toContain("start=");
  });

  it("crear dos invitaciones seguidas deja sin efecto la primera", async () => {
    const a = (await (await postInvitacion(pedir("invitacion", undefined), ctx(GLORIA))).json()) as { enlace: string };
    const b = (await (await postInvitacion(pedir("invitacion", undefined), ctx(GLORIA))).json()) as { enlace: string };
    const ta = FORMA.exec(a.enlace)?.[1] ?? "";
    const tb = FORMA.exec(b.enlace)?.[1] ?? "";
    expect(ta).not.toBe("");
    expect(ta).not.toBe(tb);
    expect(base.hashVigente(hashDeToken(ta))).toBe(false);
    expect(base.hashVigente(hashDeToken(tb))).toBe(true);
  });

  it("sin TELEGRAM_BOT_USERNAME responde 500 y no deja invitación", async () => {
    vi.stubEnv("TELEGRAM_BOT_USERNAME", "");
    const r = await postInvitacion(pedir("invitacion", undefined), ctx(GLORIA));
    expect(r.status).toBe(500);
    expect(base.tablas.invitaciones).toEqual([]);
  });
});
