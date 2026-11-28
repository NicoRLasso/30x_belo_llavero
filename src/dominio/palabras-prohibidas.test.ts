import { describe, expect, it } from "vitest";
import { buscarPalabrasProhibidas } from "./palabras-prohibidas";

describe("buscarPalabrasProhibidas", () => {
  it("encuentra sin importar tildes ni mayúsculas", () => {
    expect(buscarPalabrasProhibidas("Autorizada por la SUPERFINANCIERA")).toEqual([
      "autorizad",
      "superfinanciera",
    ]);
    expect(buscarPalabrasProhibidas("Sin verificación, SIN KYC")).toEqual([
      "sin verificacion",
      "sin kyc",
    ]);
  });
  it.each([
    ["sin-kyc", ["sin kyc"]],
    ["sin  kyc", ["sin kyc"]],
    ["sin kyc", ["sin kyc"]],
    ["rend​imiento", ["rendimiento"]],
    ["rend­imiento", ["rendimiento"]],
    ["‮garantiza", ["garantiza"]],
    ["ｇａｒａｎｔｉｚａ", ["garantiza"]],
    ["SIN_VERIFICACIÓN", ["sin verificacion"]],
  ])("normalización endurecida %j", (texto, esperado) => {
    expect(buscarPalabrasProhibidas(texto)).toEqual(esperado);
  });
  it("texto limpio devuelve vacío", () => {
    expect(buscarPalabrasProhibidas("Tu llave tiene un tope por pago")).toEqual([]);
  });
});
