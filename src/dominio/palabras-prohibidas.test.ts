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
  it("texto limpio devuelve vacío", () => {
    expect(buscarPalabrasProhibidas("Tu llave tiene un tope por pago")).toEqual([]);
  });
});
