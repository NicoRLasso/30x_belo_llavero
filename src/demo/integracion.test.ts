/**
 * Prueba de integración contra la base real (solo con S107_INTEGRACION=1 y las
 * variables de Supabase cargadas desde el shell; `pnpm check` la salta).
 *
 * Crea dos usuarios anónimos propios con su espacio, los siembra y comprueba:
 * aislamiento por la API REST, reinicio solo del propio espacio, siembra
 * idempotente, permisos de la función por RPC y tiempo. Borra SOLO los
 * usuarios que creó (por id; la cascada arrastra sus filas).
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { crearClienteAdmin } from "@/datos/admin";
import { reiniciarEspacio, sembrarEspacio } from "./espacio";

const activa =
  process.env.S107_INTEGRACION === "1" &&
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) &&
  Boolean(process.env.SUPABASE_SECRET_KEY);

type Espacio = { id: string; cliente: SupabaseClient };

describe.skipIf(!activa)("S-107 contra la base real", () => {
  const admin = activa ? crearClienteAdmin() : (null as never);
  const espacios: Espacio[] = [];
  const msSiembra: number[] = [];

  async function nuevoEspacio(): Promise<Espacio> {
    const cliente = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const { data, error } = await cliente.auth.signInAnonymously();
    if (error || !data.user) throw new Error("no se pudo crear el usuario anónimo");
    const id = data.user.id;
    const e: Espacio = { id, cliente };
    espacios.push(e);
    const ins = await admin
      .from("espacios")
      .insert({ dueno_id: id, expira_en: new Date(Date.now() + 3_600_000).toISOString(), ip_hash: null });
    if (ins.error) throw new Error("no se pudo crear el espacio");
    const t0 = performance.now();
    await sembrarEspacio(id);
    msSiembra.push(performance.now() - t0);
    return e;
  }

  async function foto(e: Espacio) {
    const [llaves, movs, saldo, depositos] = await Promise.all([
      e.cliente.from("llaves").select("id, nombre, estado, cupo_cop, tope_pago_cop"),
      e.cliente.from("movimientos").select("id, monto_cop, llave_id"),
      e.cliente.from("belo_saldos").select("monto_micro"),
      e.cliente.from("belo_depositos").select("monto_micro"),
    ]);
    return {
      llaves: llaves.data ?? [],
      movimientos: movs.data ?? [],
      saldo: saldo.data?.[0]?.monto_micro,
      depositos: depositos.data ?? [],
    };
  }

  let a: Espacio;
  let b: Espacio;

  beforeAll(async () => {
    a = await nuevoEspacio();
    b = await nuevoEspacio();
  }, 30_000);

  afterAll(async () => {
    for (const e of espacios) await admin.auth.admin.deleteUser(e.id);
  }, 30_000);

  it("dos espacios sembrados tienen la misma forma y cada uno ve solo lo suyo", async () => {
    const [fa, fb] = await Promise.all([foto(a), foto(b)]);
    for (const f of [fa, fb]) {
      expect(f.llaves).toHaveLength(3);
      expect(f.movimientos).toHaveLength(7);
      expect(f.saldo).toBe(1_121_473_158);
      expect(f.depositos).toHaveLength(1);
    }
    const idsA = new Set([...fa.llaves.map((l) => l.id), ...fa.movimientos.map((m) => m.id)]);
    for (const id of [...fb.llaves.map((l) => l.id), ...fb.movimientos.map((m) => m.id)]) {
      expect(idsA.has(id)).toBe(false);
    }
    const duenosVistosPorA = await a.cliente.from("duenos").select("id");
    expect(duenosVistosPorA.data?.map((d) => d.id)).toEqual([a.id]);
  });

  it("las cifras sembradas coinciden con el recorrido", async () => {
    const f = await foto(a);
    const gloria = f.llaves.find((l) => l.nombre === "Gloria");
    expect(gloria).toMatchObject({ estado: "invitada", cupo_cop: 800_000, tope_pago_cop: 150_000 });
    const deGloria = f.movimientos.filter((m) => m.llave_id === gloria?.id);
    expect(deGloria).toHaveLength(5);
    expect(deGloria.reduce((s, m) => s + m.monto_cop, 0)).toBe(372_000);
    expect(f.llaves.find((l) => l.nombre === "Tía Marta")?.estado).toBe("activa");
    expect(f.llaves.find((l) => l.nombre === "Julián")?.estado).toBe("congelada");
  });

  it("sembrar dos veces el mismo espacio no duplica filas", async () => {
    const antes = await foto(a);
    await sembrarEspacio(a.id);
    const despues = await foto(a);
    expect(despues.llaves).toHaveLength(antes.llaves.length);
    expect(despues.movimientos).toHaveLength(antes.movimientos.length);
    expect(despues.saldo).toBe(antes.saldo);
  });

  it("reiniciar A lo deja en el estado inicial y no toca a B", async () => {
    // A queda con un cambio propio; B también (que el reinicio de A no debe deshacer).
    await admin.from("llaves").update({ estado: "activa" }).eq("dueno_id", a.id).eq("nombre", "Julián");
    await admin.from("llaves").update({ estado: "congelada" }).eq("dueno_id", b.id).eq("nombre", "Tía Marta");
    await admin.from("belo_saldos").update({ monto_micro: 5 }).eq("dueno_id", a.id);
    const bAntes = await foto(b);

    await reiniciarEspacio(a.id, { mantenerVinculo: false });

    const fa = await foto(a);
    expect(fa.saldo).toBe(1_121_473_158);
    expect(fa.llaves.find((l) => l.nombre === "Julián")?.estado).toBe("congelada");
    expect(fa.movimientos).toHaveLength(7);
    const fb = await foto(b);
    expect(fb).toEqual(bAntes);
    expect(fb.llaves.find((l) => l.nombre === "Tía Marta")?.estado).toBe("congelada");
  });

  it("un usuario authenticated no puede ejecutar las funciones por RPC", async () => {
    const s = await a.cliente.rpc("sembrar_espacio", { p_dueno: b.id });
    expect(s.error?.code).toBe("42501");
    const r = await a.cliente.rpc("reiniciar_espacio", { p_dueno: b.id, p_mantener_vinculo: false });
    expect(r.error?.code).toBe("42501");
    const anon = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const x = await anon.rpc("reiniciar_espacio", { p_dueno: b.id, p_mantener_vinculo: false });
    expect(x.error?.code).toBe("42501");
    expect((await foto(b)).movimientos).toHaveLength(7);
  });

  it("la siembra por la API tarda menos de 1 segundo", () => {
    console.log(`tiempo de siembra por RPC (ms): ${msSiembra.map((m) => Math.round(m)).join(", ")}`);
    for (const ms of msSiembra) expect(ms).toBeLessThan(1000);
  });
});
