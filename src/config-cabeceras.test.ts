import { describe, expect, it } from "vitest";
import nextConfig, { fuenteReferrerGlobal } from "../next.config";

describe("cabeceras de seguridad globales", () => {
  it("se definen para todas las rutas", async () => {
    const reglas = (await nextConfig.headers?.()) ?? [];
    const global = reglas.find((r) => r.source === "/:path*");
    const claves = new Map((global?.headers ?? []).map((h) => [h.key, h.value]));
    expect(claves.get("X-Frame-Options")).toBe("DENY");
    expect(claves.get("Content-Security-Policy")).toBe("frame-ancestors 'none'");
    expect(claves.get("X-Content-Type-Options")).toBe("nosniff");
    expect(claves.get("Permissions-Policy")).toBe("camera=(), microphone=(), geolocation=()");
  });

  it("Referrer-Policy global no cubre /api/verificacion ni /verificar", async () => {
    const reglas = (await nextConfig.headers?.()) ?? [];
    const regla = reglas.find((r) => r.source === fuenteReferrerGlobal);
    expect(regla?.headers).toEqual([{ key: "Referrer-Policy", value: "strict-origin-when-cross-origin" }]);
    const re = new RegExp(`^${fuenteReferrerGlobal}$`);
    expect(re.test("/")).toBe(true);
    expect(re.test("/demo/qr")).toBe(true);
    expect(re.test("/api/verificacion/estado")).toBe(false);
    expect(re.test("/verificar")).toBe(false);
  });
});
