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
  let llaves: string[] = [];

  async function crearLlaves(n: number): Promise<string[]> {
    const filas = Array.from({ length: n }, (_, i) => ({
      dueno_id: duenoId,
      nombre: `Prueba ${i}`,
      relacion: "otra",
      ciudad: "Bogotá",
      cupo_cop: 800_000,
      tope_pago_cop: 100_000,
      max_pagos_dia: 5,
    }));
    const l = await admin.from("llaves").insert(filas).select("id");
    if (l.error) throw new Error(`siembra llaves: ${l.error.code}`);
    return l.data.map((f) => f.id);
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
    llaves = await crearLlaves(4);
  });

  afterAll(async () => {
    if (duenoId) await admin.auth.admin.deleteUser(duenoId); // arrastra espacio, dueno, llaves y uso_ia_dueno
    await admin.from("uso_ia_global").delete().eq("dia", DIA);
  });

  it("101 llamadas del dueño en 4 llaves: la 101 da TOPE_DUENO; reiniciar el espacio no baja su contador", async () => {
    let ultimo = "";
    for (let i = 0; i < 101; i++) {
      const r = await consumir(llaves[i % 4] as string);
      if (r.error) throw new Error(`rpc: ${r.error.code}`);
      ultimo = r.data;
      if (i < 100) expect(ultimo).toBe("OK");
    }
    expect(ultimo).toBe("TOPE_DUENO");
    expect((await contadores(llaves[0] as string)).dueno).toBe(100);

    const rei = await admin.rpc("reiniciar_espacio", { p_dueno: duenoId, p_mantener_vinculo: false });
    expect(rei.error).toBeNull();
    const nuevas = await admin.from("llaves").select("id").eq("dueno_id", duenoId);
    const nueva = nuevas.data?.[0]?.id as string;
    expect(llaves).not.toContain(nueva);

    const despues = await consumir(nueva);
    expect(despues.data).toBe("TOPE_DUENO");
    expect((await contadores(nueva)).dueno).toBe(100);
    llaves = (nuevas.data ?? []).map((f) => f.id);
  });

  it("con el dueño en 100, una llamada más da TOPE_DUENO y no cambia ningún contador", async () => {
    const llave = llaves[0] as string;
    const antes = await contadores(llave);
    expect(antes.dueno).toBe(100);
    const r = await consumir(llave);
    expect(r.data).toBe("TOPE_DUENO");
    expect(await contadores(llave)).toEqual(antes);
  });

  it("5 llamadas concurrentes con el dueño en 99: exactamente una OK", async () => {
    const llave = llaves[0] as string;
    const w = await admin.from("uso_ia_dueno").update({ llamadas: 99 }).eq("dueno_id", duenoId).eq("dia", DIA);
    expect(w.error).toBeNull();
    const antes = await contadores(llave);
    const rs = await Promise.all(Array.from({ length: 5 }, () => consumir(llave)));
    const datos = rs.map((r) => r.data);
    expect(datos.filter((x) => x === "OK")).toHaveLength(1);
    expect(datos.filter((x) => x === "TOPE_DUENO")).toHaveLength(4);
    const despues = await contadores(llave);
    expect(despues.dueno).toBe(100);
    expect(despues.global).toBe(antes.global + 1);
    expect(despues.llave).toBe(antes.llave + 1);
  });

  it("10 llamadas concurrentes a espacios_marcar_reinicio del mismo dueño: exactamente una true", async () => {
    const rs = await Promise.all(
      Array.from({ length: 10 }, () => admin.rpc("espacios_marcar_reinicio", { p_dueno_id: duenoId, p_min_segundos: 60 })),
    );
    expect(rs.every((r) => r.error === null)).toBe(true);
    expect(rs.filter((r) => r.data === true)).toHaveLength(1);
    expect(rs.filter((r) => r.data === false)).toHaveLength(9);
  });
});
