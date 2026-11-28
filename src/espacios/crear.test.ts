import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { crearEspacio, DURACION_ESPACIO_MS, origenPermitido, type DepsCreacion } from "./crear";

const UID = "c0000000-0000-4000-8000-00000000000c";
const AHORA = new Date("2026-11-28T12:00:00.000Z");

function deps(cambios: Partial<DepsCreacion> = {}) {
  const pasos: string[] = [];
  const filas: unknown[] = [];
  const d: DepsCreacion = {
    antesDeCrear: async () => {
      pasos.push("antes");
      return { ok: true, ipHash: null };
    },
    iniciarAnonimo: async () => {
      pasos.push("anonimo");
      return UID;
    },
    insertarEspacio: async (fila) => {
      pasos.push("espacio");
      filas.push(fila);
    },
    sembrar: async (id) => {
      pasos.push(`sembrar:${id}`);
    },
    borrarUsuario: async (id) => {
      pasos.push(`borrar:${id}`);
    },
    ahora: () => AHORA,
    log: () => {},
    ...cambios,
  };
  return { d, pasos, filas };
}

const peticion = { headers: new Headers({ "x-dueno-id": "a0000000-0000-4000-8000-00000000000a" }) };

describe("crearEspacio", () => {
  it("crea la sesión, la fila con caducidad a 72 h y siembra, en ese orden", async () => {
    const { d, pasos, filas } = deps();
    expect(await crearEspacio(peticion, d)).toEqual({ ok: true, duenoId: UID });
    expect(pasos).toEqual(["antes", "anonimo", "espacio", `sembrar:${UID}`]);
    expect(filas).toEqual([
      { dueno_id: UID, expira_en: new Date(AHORA.getTime() + DURACION_ESPACIO_MS).toISOString(), ip_hash: null },
    ]);
    expect(DURACION_ESPACIO_MS).toBe(72 * 3600 * 1000);
  });

  it("el dueño sale siempre de la sesión anónima, no de la petición", async () => {
    const { d, filas } = deps();
    await crearEspacio(peticion, d);
    expect(filas).toMatchObject([{ dueno_id: UID }]);
  });

  it("si el gancho rechaza, no inicia sesión ni crea nada", async () => {
    const { d, pasos } = deps({ antesDeCrear: async () => ({ ok: false, motivo: "LIMITE_IP", estadoHttp: 429 }) });
    expect(await crearEspacio(peticion, d)).toEqual({ ok: false, motivo: "LIMITE_IP", estadoHttp: 429 });
    expect(pasos).toEqual([]);
  });

  it("si falla la siembra, borra el usuario anónimo y devuelve error", async () => {
    const { d, pasos } = deps({
      sembrar: async () => {
        throw new Error("falla");
      },
    });
    expect(await crearEspacio(peticion, d)).toEqual({ ok: false, motivo: "ERROR_SIEMBRA", estadoHttp: 500 });
    expect(pasos).toEqual(["antes", "anonimo", "espacio", `borrar:${UID}`]);
  });

  it("si falla la fila de espacios, también borra el usuario", async () => {
    const { d, pasos } = deps({
      insertarEspacio: async () => {
        throw new Error("falla");
      },
    });
    const r = await crearEspacio(peticion, d);
    expect(r.ok).toBe(false);
    expect(pasos).toEqual(["antes", "anonimo", `borrar:${UID}`]);
  });

  it("si falla el inicio anónimo, no toca la base", async () => {
    const { d, pasos } = deps({
      iniciarAnonimo: async () => {
        throw new Error("Anonymous sign-ins are disabled");
      },
    });
    expect(await crearEspacio(peticion, d)).toEqual({ ok: false, motivo: "ERROR_AUTH", estadoHttp: 503 });
    expect(pasos).toEqual(["antes"]);
  });

  it("un error al borrar no oculta el error original", async () => {
    const { d } = deps({
      sembrar: async () => {
        throw new Error("falla");
      },
      borrarUsuario: async () => {
        throw new Error("tampoco");
      },
    });
    expect(await crearEspacio(peticion, d)).toMatchObject({ ok: false, motivo: "ERROR_SIEMBRA" });
  });
});

describe("origenPermitido", () => {
  const APP = "https://30x-belo-llavero.vercel.app";
  it("sin Origin se acepta (curl, scripts)", () => {
    expect(origenPermitido(null, APP)).toBe(true);
  });
  it("el mismo origen se acepta, con o sin barra final en APP_URL", () => {
    expect(origenPermitido(APP, APP)).toBe(true);
    expect(origenPermitido(APP, `${APP}/`)).toBe(true);
  });
  it("cualquier otro origen se rechaza", () => {
    for (const o of [
      "https://otro.example",
      "http://30x-belo-llavero.vercel.app",
      "https://30x-belo-llavero.vercel.app.evil.example",
      "https://evil.30x-belo-llavero.vercel.app",
      "null",
      "",
    ]) {
      expect(origenPermitido(o, APP)).toBe(false);
    }
  });
  it("con APP_URL inválida se rechaza todo Origin", () => {
    expect(origenPermitido(APP, "no es url")).toBe(false);
  });
});
