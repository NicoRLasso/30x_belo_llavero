/**
 * Integración S-110a contra un servidor y la base real. Corre solo si hay
 * APP_URL, la URL y llave publicable de Supabase y la llave secreta (para
 * preparar datos y borrar lo creado). Contra local:
 *   APP_URL=http://localhost:<puerto> pnpm vitest run src/auth/aislamiento.test.ts
 * Borra al final, por id, cada usuario que creó (la cascada se lleva sus filas).
 */
import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

type ParCookie = { name: string; value: string };
let cookiesActuales: ParCookie[] = [];
vi.mock("next/headers", () => ({
  cookies: async () => ({ getAll: () => cookiesActuales, set: () => {} }),
}));

import { crearClienteAdmin } from "@/datos/admin";
import { crearClienteSesion, exigirDueno, NoAutorizado } from "./servidor";

const BASE = process.env.APP_URL?.replace(/\/+$/, "");
const hayEntorno = Boolean(
  BASE &&
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY &&
    process.env.SUPABASE_SECRET_KEY,
);

const creados: string[] = [];

type Espacio = { duenoId: string; cookies: ParCookie[] };

function cabeceraCookie(cookies: readonly ParCookie[]): string {
  return cookies.map((c) => `${c.name}=${c.value}`).join("; ");
}

function leerSetCookies(res: Response): ParCookie[] {
  return res.headers
    .getSetCookie()
    .map((l) => {
      const par = l.split(";")[0] ?? "";
      const i = par.indexOf("=");
      return { name: par.slice(0, i).trim(), value: par.slice(i + 1).trim() };
    })
    .filter((c) => c.name !== "" && c.value !== "");
}

async function crear(init: RequestInit = {}): Promise<Espacio> {
  const res = await fetch(`${BASE}/api/espacios`, { method: "POST", redirect: "manual", ...init });
  const cuerpo = (await res.json()) as { ok: boolean; duenoId?: string; motivo?: string };
  expect(res.status, `motivo: ${cuerpo.motivo ?? "-"}`).toBe(200);
  expect(cuerpo.ok).toBe(true);
  const duenoId = cuerpo.duenoId ?? "";
  creados.push(duenoId);
  const cookies = leerSetCookies(res);
  expect(cookies.length).toBeGreaterThan(0);
  return { duenoId, cookies };
}

async function comoSesion<T>(espacio: Espacio | null, f: () => Promise<T>): Promise<T> {
  cookiesActuales = espacio?.cookies ?? [];
  try {
    return await f();
  } finally {
    cookiesActuales = [];
  }
}

describe.skipIf(!hayEntorno)("aislamiento entre espacios (integración)", { timeout: 30_000 }, () => {
  const admin = hayEntorno ? crearClienteAdmin() : null;
  let a: Espacio;
  let b: Espacio;

  afterAll(async () => {
    for (const id of creados) {
      if (id) await admin?.auth.admin.deleteUser(id);
    }
    if (creados.length > 0) {
      const { data } = await admin!.from("espacios").select("dueno_id").in("dueno_id", creados);
      console.log(`limpieza: ${creados.length} usuarios borrados; filas de espacios restantes: ${data?.length ?? "?"}`);
    }
  });

  it("crear un espacio devuelve una sesión cuyo auth.uid() tiene fila en espacios y duenos", async () => {
    a = await crear();
    const { duenoId } = await comoSesion(a, () => exigirDueno());
    expect(duenoId).toBe(a.duenoId);
    const espacio = await admin!.from("espacios").select("dueno_id, expira_en").eq("dueno_id", a.duenoId).single();
    const dueno = await admin!.from("duenos").select("id").eq("id", a.duenoId).single();
    expect(espacio.data?.dueno_id).toBe(a.duenoId);
    expect(dueno.data?.id).toBe(a.duenoId);
    const horas = (Date.parse(espacio.data?.expira_en ?? "") - Date.now()) / 3_600_000;
    expect(horas).toBeGreaterThan(71.9);
    expect(horas).toBeLessThanOrEqual(72);
    console.log(`A=${a.duenoId.slice(0, 8)} espacios=1 duenos=1 exigirDueno=A`);
  });

  it("dos creaciones dan dos espacios distintos y cada sesión solo lee lo suyo por RLS", async () => {
    b = await crear();
    expect(b.duenoId).not.toBe(a.duenoId);

    const llave = await admin!
      .from("llaves")
      .insert({
        dueno_id: b.duenoId,
        nombre: "Prueba aislamiento",
        relacion: "prueba",
        ciudad: "Bogotá",
        cupo_cop: 100_000,
        tope_pago_cop: 50_000,
        max_pagos_dia: 1,
      })
      .select("id")
      .single();
    expect(llave.error).toBeNull();

    const vistaA = await comoSesion(a, async () => {
      const c = await crearClienteSesion();
      return {
        espacios: (await c.from("espacios").select("dueno_id")).data ?? [],
        duenos: (await c.from("duenos").select("id")).data ?? [],
        llaves: (await c.from("llaves").select("id, dueno_id")).data ?? [],
      };
    });
    const vistaB = await comoSesion(b, async () => {
      const c = await crearClienteSesion();
      return {
        espacios: (await c.from("espacios").select("dueno_id")).data ?? [],
        llaves: (await c.from("llaves").select("id, dueno_id")).data ?? [],
      };
    });

    expect(vistaA.espacios).toEqual([{ dueno_id: a.duenoId }]);
    expect(vistaA.duenos).toEqual([{ id: a.duenoId }]);
    expect(vistaA.llaves).toEqual([]);
    expect(vistaB.espacios).toEqual([{ dueno_id: b.duenoId }]);
    expect(vistaB.llaves).toEqual([{ id: llave.data?.id, dueno_id: b.duenoId }]);
    console.log(
      `A≠B; sesión A ve espacios=${vistaA.espacios.length} duenos=${vistaA.duenos.length} llaves=${vistaA.llaves.length}; ` +
        `sesión B ve espacios=${vistaB.espacios.length} llaves=${vistaB.llaves.length} (la suya)`,
    );
  });

  it("la sesión no puede escribir por la API pública", async () => {
    const r = await comoSesion(a, async () => {
      const c = await crearClienteSesion();
      return c.from("espacios").insert({ dueno_id: a.duenoId, expira_en: new Date(Date.now() + 1e9).toISOString() });
    });
    expect(r.error).not.toBeNull();
    console.log(`insert con sesión A → error ${r.error?.code}`);
  });

  it("sin sesión, exigirDueno lanza NoAutorizado y RLS no devuelve filas", async () => {
    await expect(comoSesion(null, () => exigirDueno())).rejects.toBeInstanceOf(NoAutorizado);
    const filas = await comoSesion(null, async () => (await (await crearClienteSesion()).from("espacios").select("dueno_id")).data);
    expect(filas ?? []).toEqual([]);
  });

  it("/panel: con la cookie de cada espacio muestra solo ese espacio; sin cookie o con basura redirige a /", async () => {
    const panel = async (cookie?: string) =>
      fetch(`${BASE}/panel`, { redirect: "manual", headers: cookie ? { cookie } : {} });

    const conA = await panel(cabeceraCookie(a.cookies));
    const htmlA = await conA.text();
    expect(conA.status).toBe(200);
    expect(htmlA).toContain(a.duenoId.slice(0, 8));
    expect(htmlA).not.toContain(b.duenoId.slice(0, 8));

    const conB = await panel(cabeceraCookie(b.cookies));
    const htmlB = await conB.text();
    expect(conB.status).toBe(200);
    expect(htmlB).toContain(b.duenoId.slice(0, 8));
    expect(htmlB).not.toContain(a.duenoId.slice(0, 8));

    for (const cookie of [undefined, "sb-x-auth-token=base64-basura"]) {
      const r = await panel(cookie);
      expect([302, 303, 307]).toContain(r.status);
      expect(new URL(r.headers.get("location") ?? "", BASE).pathname).toBe("/");
    }
    console.log(`/panel con A → 200 (A), con B → 200 (B), sin cookie → 307 /, basura → 307 /`);
  });

  it("/api/panel/** sin cookie → 401", async () => {
    const r = await fetch(`${BASE}/api/panel/prueba`, { method: "POST", redirect: "manual" });
    expect(r.status).toBe(401);
    console.log(`POST /api/panel/prueba sin cookie → ${r.status}`);
  });

  it("Origin ajeno → 403 sin crear nada", async () => {
    const r = await fetch(`${BASE}/api/espacios`, {
      method: "POST",
      redirect: "manual",
      headers: { Origin: "https://otro.example" },
    });
    expect(r.status).toBe(403);
    expect(r.headers.getSetCookie()).toEqual([]);
    console.log(`POST /api/espacios con Origin ajeno → ${r.status}`);
  });

  it("un cuerpo o cabeceras manipuladas no eligen el espacio", async () => {
    const c = await crear({
      headers: {
        "content-type": "application/json",
        "x-dueno-id": a.duenoId,
        "x-forwarded-user": a.duenoId,
        cookie: cabeceraCookie(a.cookies),
      },
      body: JSON.stringify({ dueno_id: a.duenoId, duenoId: a.duenoId, id: a.duenoId }),
    });
    expect(c.duenoId).not.toBe(a.duenoId);
    expect(c.duenoId).not.toBe(b.duenoId);
    const filasA = await admin!.from("espacios").select("dueno_id").eq("dueno_id", a.duenoId);
    expect(filasA.data).toHaveLength(1);
    const { duenoId } = await comoSesion(c, () => exigirDueno());
    expect(duenoId).toBe(c.duenoId);
    console.log(`cuerpo/cabeceras con dueno_id=A → espacio nuevo C (≠A, ≠B); A sigue con 1 fila`);
  });
});
