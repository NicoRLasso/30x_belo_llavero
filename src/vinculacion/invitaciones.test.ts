import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/auth/servidor", () => ({ exigirDueno: vi.fn() }));
vi.mock("@/datos/admin", () => ({ crearClienteAdmin: vi.fn() }));
vi.mock("@/datos/llaves", () => ({ estadoDeLlave: vi.fn() }));

import {
  aceptarInvitacion,
  crearInvitacion,
  crearInvitacionDeSesion,
  ErrorInvitacion,
  hashDeToken,
  tokenBienFormado,
  type DepsInvitaciones,
} from "./invitaciones";

const DUENO_A = "a0000000-0000-4000-8000-00000000000a";
const LLAVE_B = "b0000000-0000-4000-8000-00000000000b";
const LLAVE = "c0000000-0000-4000-8000-00000000000c";
const TOKEN = "A".repeat(43);

function deps(cambios: Partial<DepsInvitaciones> = {}) {
  const llamadas = { crear: [] as unknown[], aceptar: [] as unknown[], logs: [] as string[] };
  const d: DepsInvitaciones = {
    crearRpc: async (a) => {
      llamadas.crear.push(a);
      return { data: "2026-11-29T12:00:00+00:00", error: null };
    },
    aceptarRpc: async (a) => {
      llamadas.aceptar.push(a);
      return {
        data: { ok: true, llave_id: LLAVE, llave_nombre: "Gloria", dueno_nombre: "Camilo Ríos", cupo_cop: 800_000, movido: false },
        error: null,
      };
    },
    gastadoPeriodoCop: async () => 372_000,
    generarToken: () => TOKEN,
    usuarioBot: () => "llavero_bot",
    ahora: () => new Date("2026-11-28T12:00:00Z"),
    log: (m) => llamadas.logs.push(m),
    ...cambios,
  };
  return { d, llamadas };
}

describe("token", () => {
  it("32 bytes aleatorios en base64url son 43 caracteres del alfabeto permitido", async () => {
    const { randomBytes } = await import("node:crypto");
    for (let i = 0; i < 50; i++) {
      const t = randomBytes(32).toString("base64url");
      expect(t).toHaveLength(43);
      expect(tokenBienFormado(t)).toBe(true);
    }
  });

  it("rechaza vacío, largo, corto y caracteres fuera del alfabeto", () => {
    expect(tokenBienFormado("")).toBe(false);
    expect(tokenBienFormado("A".repeat(1000))).toBe(false);
    expect(tokenBienFormado("A".repeat(42))).toBe(false);
    expect(tokenBienFormado("A".repeat(42) + "=")).toBe(false);
    expect(tokenBienFormado("A".repeat(42) + "ñ")).toBe(false);
    expect(tokenBienFormado("A".repeat(42) + " ")).toBe(false);
    expect(tokenBienFormado("A".repeat(42) + "'")).toBe(false);
  });

  it("el hash es SHA-256 hexadecimal del token", () => {
    expect(hashDeToken(TOKEN)).toBe(createHash("sha256").update(TOKEN).digest("hex"));
    expect(hashDeToken(TOKEN)).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("crearInvitacion", () => {
  it("devuelve el enlace con el token y envía solo el hash a la base", async () => {
    const { d, llamadas } = deps();
    const r = await crearInvitacion({ duenoId: DUENO_A, llaveId: LLAVE }, d);
    expect(r.enlace).toBe(`https://t.me/llavero_bot?start=${TOKEN}`);
    expect(r.expiraEn).toBe("2026-11-29T12:00:00.000Z");
    expect(llamadas.crear).toEqual([{ duenoId: DUENO_A, llaveId: LLAVE, tokenHash: hashDeToken(TOKEN) }]);
    expect(JSON.stringify(llamadas.crear)).not.toContain(TOKEN);
    expect(llamadas.logs.join(" ")).not.toContain(TOKEN);
  });

  it("una llave que no es del dueño se rechaza (LLAVE_AJENA) sin filtrar el token", async () => {
    const { d, llamadas } = deps({
      crearRpc: async () => ({ data: null, error: { code: "P0001", message: "LLAVE_AJENA" } }),
    });
    const e = await crearInvitacion({ duenoId: DUENO_A, llaveId: LLAVE_B }, d).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ErrorInvitacion);
    expect((e as ErrorInvitacion).codigo).toBe("LLAVE_AJENA");
    expect((e as ErrorInvitacion).message).not.toContain(TOKEN);
    expect(llamadas.logs.join(" ")).not.toContain(TOKEN);
  });

  it("sin usuario del bot configurado falla con un error de configuración", async () => {
    const { d } = deps({ usuarioBot: () => undefined });
    await expect(crearInvitacion({ duenoId: DUENO_A, llaveId: LLAVE }, d)).rejects.toMatchObject({ codigo: "CONFIGURACION" });
  });

  it("un identificador que no es uuid se rechaza sin llamar a la base", async () => {
    const { d, llamadas } = deps();
    await expect(crearInvitacion({ duenoId: DUENO_A, llaveId: "no-es-uuid" }, d)).rejects.toMatchObject({ codigo: "LLAVE_AJENA" });
    expect(llamadas.crear).toHaveLength(0);
  });

  it("un error de base no filtra el token en el mensaje ni en el registro", async () => {
    const { d, llamadas } = deps({ crearRpc: async () => ({ data: null, error: { code: "XX000", message: `boom ${TOKEN}` } }) });
    const e = await crearInvitacion({ duenoId: DUENO_A, llaveId: LLAVE }, d).catch((x: unknown) => x);
    expect((e as ErrorInvitacion).codigo).toBe("ERROR_BASE");
    expect((e as ErrorInvitacion).message).not.toContain(TOKEN);
    expect(llamadas.logs.join(" ")).not.toContain(TOKEN);
  });

  it("dos invitaciones seguidas: cada una manda su propio hash (la base deja sin efecto la primera)", async () => {
    const tokens = ["B".repeat(43), "C".repeat(43)];
    let i = 0;
    const { d, llamadas } = deps({ generarToken: () => tokens[i++] ?? "" });
    await crearInvitacion({ duenoId: DUENO_A, llaveId: LLAVE }, d);
    await crearInvitacion({ duenoId: DUENO_A, llaveId: LLAVE }, d);
    expect(llamadas.crear).toHaveLength(2);
    expect((llamadas.crear[0] as { tokenHash: string }).tokenHash).not.toBe((llamadas.crear[1] as { tokenHash: string }).tokenHash);
  });
});

describe("crearInvitacionDeSesion", () => {
  it("sin sesión propaga NoAutorizado (la ruta responde 401) y no toca la base", async () => {
    const { d, llamadas } = deps();
    class NoAutorizado extends Error {}
    const sesion = async () => {
      throw new NoAutorizado("sin sesión");
    };
    await expect(crearInvitacionDeSesion(LLAVE, d, sesion)).rejects.toBeInstanceOf(NoAutorizado);
    expect(llamadas.crear).toHaveLength(0);
  });

  it("el dueño sale de la sesión: la llave de otro espacio se rechaza", async () => {
    const { d, llamadas } = deps({
      crearRpc: async (a) => {
        llamadas.crear.push(a);
        return { data: null, error: { code: "P0001", message: "LLAVE_AJENA" } };
      },
    });
    await expect(crearInvitacionDeSesion(LLAVE_B, d, async () => ({ duenoId: DUENO_A }))).rejects.toMatchObject({
      codigo: "LLAVE_AJENA",
    });
    expect(llamadas.crear).toEqual([{ duenoId: DUENO_A, llaveId: LLAVE_B, tokenHash: hashDeToken(TOKEN) }]);
  });
});

describe("aceptarInvitacion", () => {
  it("token válido: devuelve la llave, el dueño y lo disponible (cupo menos gastado)", async () => {
    const { d, llamadas } = deps();
    const r = await aceptarInvitacion({ token: TOKEN, chatId: 990000001 }, d);
    expect(r).toEqual({
      ok: true,
      llave: { id: LLAVE, nombre: "Gloria" },
      nombreDueno: "Camilo Ríos",
      disponibleCop: 428_000,
      movidoDesdeOtroEspacio: false,
    });
    expect(llamadas.aceptar).toEqual([{ tokenHash: hashDeToken(TOKEN), chat: 990000001 }]);
  });

  it("lo disponible nunca es negativo", async () => {
    const { d } = deps({ gastadoPeriodoCop: async () => 9_000_000 });
    const r = await aceptarInvitacion({ token: TOKEN, chatId: 5 }, d);
    expect(r.ok && r.disponibleCop).toBe(0);
  });

  it.each(["USADA", "VENCIDA", "INVALIDA", "LLAVE_CONGELADA"] as const)("pasa el motivo %s de la base", async (motivo) => {
    const { d } = deps({ aceptarRpc: async () => ({ data: { ok: false, motivo }, error: null }) });
    expect(await aceptarInvitacion({ token: TOKEN, chatId: 5 }, d)).toEqual({ ok: false, motivo });
  });

  it.each([["vacío", ""], ["de 1.000 caracteres", "A".repeat(1000)], ["fuera del alfabeto", "!".repeat(43)], ["con espacios", "A".repeat(21) + " " + "A".repeat(21)]])(
    "token %s: INVALIDA sin consultar la base",
    async (_n, token) => {
      const { d, llamadas } = deps();
      expect(await aceptarInvitacion({ token, chatId: 5 }, d)).toEqual({ ok: false, motivo: "INVALIDA" });
      expect(llamadas.aceptar).toHaveLength(0);
    },
  );

  it("chat inválido: INVALIDA sin consultar la base", async () => {
    const { d, llamadas } = deps();
    expect(await aceptarInvitacion({ token: TOKEN, chatId: Number.NaN }, d)).toEqual({ ok: false, motivo: "INVALIDA" });
    expect(llamadas.aceptar).toHaveLength(0);
  });

  it("indica si el chat se movió desde otro espacio", async () => {
    const { d } = deps({
      aceptarRpc: async () => ({
        data: { ok: true, llave_id: LLAVE, llave_nombre: "Gloria", dueno_nombre: "Camilo", cupo_cop: 800_000, movido: true },
        error: null,
      }),
    });
    const r = await aceptarInvitacion({ token: TOKEN, chatId: 5 }, d);
    expect(r.ok && r.movidoDesdeOtroEspacio).toBe(true);
  });

  it("un error de base o una respuesta rara lanzan ErrorInvitacion sin el token", async () => {
    const { d, llamadas } = deps({ aceptarRpc: async () => ({ data: null, error: { code: "XX000", message: TOKEN } }) });
    const e = await aceptarInvitacion({ token: TOKEN, chatId: 5 }, d).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ErrorInvitacion);
    expect((e as Error).message).not.toContain(TOKEN);
    expect(llamadas.logs.join(" ")).not.toContain(TOKEN);

    const { d: d2 } = deps({ aceptarRpc: async () => ({ data: { ok: "tal vez" }, error: null }) });
    await expect(aceptarInvitacion({ token: TOKEN, chatId: 5 }, d2)).rejects.toBeInstanceOf(ErrorInvitacion);
  });
});
