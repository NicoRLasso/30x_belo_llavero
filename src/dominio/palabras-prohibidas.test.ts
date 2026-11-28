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
    ["sin\u00A0kyc", ["sin kyc"]],
    ["rend\u200Bimiento", ["rendimiento"]],
    ["rend\u00ADimiento", ["rendimiento"]],
    ["\u202Egarantiza", ["garantiza"]],
    ["\uFF47\uFF41\uFF52\uFF41\uFF4E\uFF54\uFF49\uFF5A\uFF41", ["garantiza"]],
    ["SIN_VERIFICACIÓN", ["sin verificacion"]],
  ])("normalización endurecida %j", (texto, esperado) => {
    expect(buscarPalabrasProhibidas(texto)).toEqual(esperado);
  });
  it("texto limpio devuelve vacío", () => {
    expect(buscarPalabrasProhibidas("Tu llave tiene un tope por pago")).toEqual([]);
  });
});
