/**
 * Topes de IA y pausa de reinicio contra la base real (S-137).
 * Corre solo si hay SUPABASE_DB_URL y la configuración del servidor de Supabase,
 * y la migración `20261128000600_topes_ia_reinicio.sql` ya está aplicada
 * (`pnpm check` sin variables la salta). Crea su propio usuario y espacio, usa un
 * día de prueba lejano para no tocar el contador global real, y borra solo lo suyo.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { crearClienteAdmin } from "@/datos/admin";

const hayBase = Boolean(
  process.env.SUPABASE_DB_URL && process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SECRET_KEY,
);

const DIA = "2099-06-15";
const GRANDE = 1_000_000; // tope global que no estorba

describe.skipIf(!hayBase)("topes de IA y pausa de reinicio (base real)", () => {
  const admin = hayBase ? crearClienteAdmin() : (null as never);
  let duenoId = "";

  /** Llaves del dueño; si hay menos de `n`, crea las que faltan. */
  async function llavesDelDueno(n: number): Promise<string[]> {
    const ya = await admin.from("llaves").select("id").eq("dueno_id", duenoId);
    if (ya.error) throw new Error(`lee llaves: ${ya.error.code}`);
    const ids = ya.data.map((f) => f.id);
    const faltan = n - ids.length;
    if (faltan > 0) {
      const filas = Array.from({ length: faltan }, (_, i) => ({
        dueno_id: duenoId,
        nombre: `Prueba ${randomUUID().slice(0, 8)}${i}`,
        relacion: "otra",
        ciudad: "Bogotá",
        cupo_cop: 800_000,
        tope_pago_cop: 100_000,
        max_pagos_dia: 5,
      }));
      const l = await admin.from("llaves").insert(filas).select("id");
      if (l.error) throw new Error(`siembra llaves: ${l.error.code}`);
      ids.push(...l.data.map((f) => f.id));
    }
    return ids;
  }

  /** Borra los contadores del día de prueba (los del dueño y el global). */
  async function limpiarDia() {
    await admin.from("uso_ia_global").delete().eq("dia", DIA);
    await admin.from("uso_ia_dueno").delete().eq("dueno_id", duenoId).eq("dia", DIA);
    await admin.from("uso_ia").delete().eq("dueno_id", duenoId).eq("dia", DIA);
  }

  /** Fija los contadores del día directamente. */
  async function fijar(dueno: number, porLlave: Record<string, number>) {
    await limpiarDia();
    const d = await admin.from("uso_ia_dueno").insert({ dueno_id: duenoId, dia: DIA, llamadas: dueno });
    if (d.error) throw new Error(`fija dueno: ${d.error.code}`);
    const g = await admin.from("uso_ia_global").insert({ dia: DIA, llamadas: dueno });
    if (g.error) throw new Error(`fija global: ${g.error.code}`);
    const filas = Object.entries(porLlave).map(([llave_id, llamadas]) => ({ dueno_id: duenoId, llave_id, dia: DIA, llamadas }));
    if (filas.length > 0) {
      const l = await admin.from("uso_ia").insert(filas);
      if (l.error) throw new Error(`fija llaves: ${l.error.code}`);
    }
  }

  const consumir = (llave: string) =>
    admin.rpc("uso_ia_consumir_v2", {
      p_dueno_id: duenoId,
      p_llave_id: llave,
      p_dia: DIA,
      p_tope_llave: 30,
      p_tope_dueno: 100,
      p_tope_global: GRANDE,
    });

  async function contadores(llave: string) {
    const [d, g, l] = await Promise.all([
      admin.from("uso_ia_dueno").select("llamadas").eq("dueno_id", duenoId).eq("dia", DIA).maybeSingle(),
      admin.from("uso_ia_global").select("llamadas").eq("dia", DIA).maybeSingle(),
      admin.from("uso_ia").select("llamadas").eq("llave_id", llave).eq("dia", DIA).maybeSingle(),
    ]);
    return { dueno: d.data?.llamadas ?? 0, global: g.data?.llamadas ?? 0, llave: l.data?.llamadas ?? 0 };
  }

  beforeAll(async () => {
    const u = await admin.auth.admin.createUser({ email: `s137-${randomUUID()}@example.invalid`, email_confirm: true });
    if (u.error || !u.data.user) throw new Error("no se pudo crear el usuario de prueba");
    duenoId = u.data.user.id;
    const e = await admin
      .from("espacios")
      .insert({ dueno_id: duenoId, expira_en: new Date(Date.now() + 3_600_000).toISOString(), ip_hash: null });
    if (e.error) throw new Error(`siembra espacio: ${e.error.code}`);
    const d = await admin.from("duenos").insert({ id: duenoId, nombre: "Prueba S-137", ciudad: "Houston", pais: "EE. UU." });
    if (d.error) throw new Error(`siembra dueno: ${d.error.code}`);
    await admin.from("uso_ia_global").delete().eq("dia", DIA); // restos de una corrida fallida
  }, 30_000);

  afterAll(async () => {
    await limpiarDia();
    if (duenoId) await admin.auth.admin.deleteUser(duenoId); // arrastra espacio, dueno, llaves y contadores
  }, 30_000);

  it("dueño en 96 repartido en 4 llaves: 4 llamadas OK y la siguiente TOPE_DUENO; reiniciar no baja su contador", async () => {
    const ls = await llavesDelDueno(4);
    const cuatro = ls.slice(0, 4);
    await fijar(96, Object.fromEntries(cuatro.map((id) => [id, 24])));
    for (let i = 0; i < 4; i++) {
      const r = await consumir(cuatro[i] as string);
      expect(r.error).toBeNull();
      expect(r.data).toBe("OK");
    }
    const r101 = await consumir(cuatro[0] as string);
    expect(r101.error).toBeNull();
    expect(r101.data).toBe("TOPE_DUENO");
    expect((await contadores(cuatro[0] as string)).dueno).toBe(100);

    const rei = await admin.rpc("reiniciar_espacio", { p_dueno: duenoId, p_mantener_vinculo: false });
    expect(rei.error).toBeNull();
    const nueva = (await llavesDelDueno(1))[0] as string;
    expect(cuatro).not.toContain(nueva);
    const despues = await consumir(nueva);
    expect(despues.error).toBeNull();
    expect(despues.data).toBe("TOPE_DUENO");
    expect((await contadores(nueva)).dueno).toBe(100);
  }, 60_000);

  it("con el dueño en 100, una llamada más da TOPE_DUENO y no cambia ningún contador", async () => {
    const llave = (await llavesDelDueno(1))[0] as string;
    await fijar(100, { [llave]: 7 });
    const antes = await contadores(llave);
    expect(antes).toEqual({ dueno: 100, global: 100, llave: 7 });
    const r = await consumir(llave);
    expect(r.error).toBeNull();
    expect(r.data).toBe("TOPE_DUENO");
    expect(await contadores(llave)).toEqual(antes);
  }, 30_000);

  it("5 llamadas concurrentes con el dueño en 99: exactamente una OK", async () => {
    const llave = (await llavesDelDueno(1))[0] as string;
    await fijar(99, { [llave]: 3 });
    const rs = await Promise.all(Array.from({ length: 5 }, () => consumir(llave)));
    expect(rs.map((r) => r.error)).toEqual([null, null, null, null, null]);
    const datos = rs.map((r) => r.data);
    expect(datos.filter((x) => x === "OK")).toHaveLength(1);
    expect(datos.filter((x) => x === "TOPE_DUENO")).toHaveLength(4);
    expect(await contadores(llave)).toEqual({ dueno: 100, global: 100, llave: 4 });
  }, 30_000);

  it("10 llamadas concurrentes a espacios_marcar_reinicio del mismo dueño: exactamente una true", async () => {
    await admin.from("espacios").update({ reiniciado_en: null }).eq("dueno_id", duenoId);
    const rs = await Promise.all(
      Array.from({ length: 10 }, () => admin.rpc("espacios_marcar_reinicio", { p_dueno_id: duenoId, p_min_segundos: 60 })),
    );
    expect(rs.every((r) => r.error === null)).toBe(true);
    expect(rs.filter((r) => r.data === true)).toHaveLength(1);
    expect(rs.filter((r) => r.data === false)).toHaveLength(9);
  }, 30_000);
});
