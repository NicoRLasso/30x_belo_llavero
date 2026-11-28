import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { config, proxy } from "./proxy";

const previo = { ...process.env };

beforeAll(() => {
  // Puerto cerrado: si algo intentara salir a la red, falla rápido.
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:9";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_prueba";
});
afterAll(() => {
  process.env = previo;
});

function pedir(ruta: string, cookie?: string, metodo = "GET"): NextRequest {
  return new NextRequest(`http://localhost:3000${ruta}`, {
    method: metodo,
    headers: cookie ? { cookie } : {},
  });
}

describe("proxy sin sesión", () => {
  it("/panel y subrutas redirigen a /", async () => {
    for (const ruta of ["/panel", "/panel/llaves"]) {
      const r = await proxy(pedir(ruta));
      expect(r.status).toBe(307);
      expect(new URL(r.headers.get("location") ?? "").pathname).toBe("/");
    }
  });

  it("/api/panel/** y /api/demo/** responden 401", async () => {
    for (const ruta of ["/api/panel/prueba", "/api/demo/reiniciar", "/api/panel"]) {
      const r = await proxy(pedir(ruta, undefined, "POST"));
      expect(r.status).toBe(401);
    }
  });

  it("una cookie de sesión basura no cuenta como sesión", async () => {
    const r = await proxy(pedir("/panel", "sb-127-auth-token=base64-basura"));
    expect(r.status).toBe(307);
  });

  it("las rutas públicas pasan", async () => {
    for (const ruta of ["/", "/demo/qr", "/api/espacios", "/api/telegram/webhook", "/api/salud/version", "/panelito"]) {
      const r = await proxy(pedir(ruta));
      expect(r.status).toBe(200);
      expect(r.headers.get("x-middleware-next")).toBe("1");
    }
  });
});

describe("verificación simulada (S-168)", () => {
  it("/verificar y /api/verificacion pasan sin tocar la sesión ni poner cookies", async () => {
    for (const ruta of ["/verificar", "/verificar/", "/api/verificacion/estado", "/api/verificacion/confirmar"]) {
      const r = await proxy(pedir(ruta, undefined, ruta.startsWith("/api") ? "POST" : "GET"));
      expect(r.status).toBe(200);
      expect(r.headers.get("x-middleware-next")).toBe("1");
      expect(r.headers.get("set-cookie")).toBeNull();
      expect(r.cookies.getAll()).toEqual([]);
    }
  });

  it("no abre la puerta a rutas parecidas", async () => {
    const r = await proxy(pedir("/panel", undefined));
    expect(r.status).toBe(307);
  });
});

describe("config del proxy", () => {
  it("no declara runtime y excluye estáticos", () => {
    expect(Object.keys(config)).toEqual(["matcher"]);
    const patron = new RegExp(`^${(config.matcher[0] ?? "").replace("/(", "/(?:")}$`);
    expect(patron.test("/panel")).toBe(true);
    expect(patron.test("/_next/static/chunk.js")).toBe(false);
  });
});
