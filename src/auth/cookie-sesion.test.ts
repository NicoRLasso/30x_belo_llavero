import { describe, expect, it } from "vitest";
import { extraerAccessToken } from "./cookie-sesion";

const SESION = JSON.stringify({ access_token: "token.de.prueba", refresh_token: "r", user: { id: "u" } });
const BASE64 = `base64-${Buffer.from(SESION, "utf8").toString("base64url")}`;
const NOMBRE = "sb-proyecto-auth-token";

describe("extraerAccessToken", () => {
  it("lee un valor en un solo trozo con prefijo base64-", () => {
    expect(extraerAccessToken([{ name: NOMBRE, value: BASE64 }])).toBe("token.de.prueba");
  });

  it("lee JSON directo sin prefijo, también codificado como URL", () => {
    expect(extraerAccessToken([{ name: NOMBRE, value: SESION }])).toBe("token.de.prueba");
    expect(extraerAccessToken([{ name: NOMBRE, value: encodeURIComponent(SESION) }])).toBe("token.de.prueba");
  });

  it("une dos trozos en orden, aunque lleguen desordenados", () => {
    const corte = Math.floor(BASE64.length / 2);
    const cookies = [
      { name: `${NOMBRE}.1`, value: BASE64.slice(corte) },
      { name: "otra", value: "x" },
      { name: `${NOMBRE}.0`, value: BASE64.slice(0, corte) },
    ];
    expect(extraerAccessToken(cookies)).toBe("token.de.prueba");
  });

  it("devuelve null si falta un trozo, no hay cookie o el valor no es una sesión", () => {
    const corte = Math.floor(BASE64.length / 2);
    expect(extraerAccessToken([{ name: `${NOMBRE}.1`, value: BASE64.slice(corte) }])).toBeNull();
    expect(extraerAccessToken([{ name: "otra", value: BASE64 }])).toBeNull();
    expect(extraerAccessToken([{ name: NOMBRE, value: "base64-@@@" }])).toBeNull();
    expect(extraerAccessToken([{ name: NOMBRE, value: JSON.stringify({ access_token: "" }) }])).toBeNull();
    expect(extraerAccessToken([{ name: `${NOMBRE}-code-verifier`, value: BASE64 }])).toBeNull();
  });
});
