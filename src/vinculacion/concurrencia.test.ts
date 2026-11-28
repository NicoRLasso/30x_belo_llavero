/**
 * Concurrencia de `aceptarInvitacion` contra la base real (S-113).
 * Corre solo si hay SUPABASE_DB_URL y la configuración del servidor de Supabase
 * (`pnpm check` sin variables la salta). Crea su propio usuario y espacio, con
 * chats sintéticos altos, y borra solo lo suyo (el usuario, por id).
 */
import { randomInt, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/auth/servidor", () => ({ exigirDueno: vi.fn() }));

import { crearClienteAdmin } from "@/datos/admin";
import { aceptarInvitacion, crearInvitacion, depsInvitacionesReales } from "./invitaciones";

const hayBase = Boolean(
  process.env.SUPABASE_DB_URL && process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SECRET_KEY,
);

describe.skipIf(!hayBase)("aceptarInvitacion: concurrencia", () => {
  const admin = hayBase ? crearClienteAdmin() : (null as never);
  let duenoId = "";
  let llaveId = "";
  const chatA = 991_000_000_000 + randomInt(0, 1_000_000_000);
  const chatB = chatA + 1;

  beforeAll(async () => {
    const u = await admin.auth.admin.createUser({
      email: `s113-${randomUUID()}@example.invalid`,
      email_confirm: true,
    });
    if (u.error || !u.data.user) throw new Error("no se pudo crear el usuario de prueba");
    duenoId = u.data.user.id;
    // En orden: duenos referencia a espacios.
    const e = await admin.from("espacios").insert({ dueno_id: duenoId, expira_en: new Date(Date.now() + 3_600_000).toISOString(), ip_hash: null });
    if (e.error) throw new Error(`siembra espacio: ${e.error.code}`);
    const d = await admin.from("duenos").insert({ id: duenoId, nombre: "Prueba S-113", ciudad: "Houston", pais: "EE. UU." });
    if (d.error) throw new Error(`siembra dueno: ${d.error.code}`);
    const l = await admin
      .from("llaves")
      .insert({
        dueno_id: duenoId,
        nombre: "Gloria",
        relacion: "madre",
        ciudad: "Bogotá",
        cupo_cop: 800_000,
        tope_pago_cop: 100_000,
        max_pagos_dia: 5,
      })
      .select("id")
      .single();
    if (l.error) throw new Error(`siembra llave: ${l.error.code}`);
    llaveId = l.data.id;
  });

  afterAll(async () => {
    if (duenoId) await admin.auth.admin.deleteUser(duenoId);
  });

  it("dos canjes simultáneos del mismo token desde chats distintos: solo uno vincula", async () => {
    const { enlace } = await crearInvitacion(
      { duenoId, llaveId },
      { ...depsInvitacionesReales, usuarioBot: () => "bot_de_prueba" },
    );
    const token = new URL(enlace).searchParams.get("start") ?? "";
    const [r1, r2] = await Promise.all([
      aceptarInvitacion({ token, chatId: chatA }, undefined),
      aceptarInvitacion({ token, chatId: chatB }, undefined),
    ]);
    const exitos = [r1, r2].filter((r) => r.ok);
    const rechazos = [r1, r2].filter((r) => !r.ok);
    expect(exitos).toHaveLength(1);
    expect(rechazos).toEqual([{ ok: false, motivo: "USADA" }]);

    const { data } = await admin.from("llaves").select("estado, telegram_chat_id").eq("id", llaveId).single();
    const ganador = r1.ok ? chatA : chatB;
    expect(data).toEqual({ estado: "activa", telegram_chat_id: ganador });
    process.stdout.write("OK concurrencia\n");
  });
});
