import { describe, expect, it } from "vitest";
import { categoriaDeMcc } from "./categorias";

describe("categoriaDeMcc", () => {
  it.each([
    ["5411", "mercado"],
    ["5499", "mercado"],
    ["5462", "mercado"],
    ["5912", "salud"],
    ["4814", "servicios"],
    ["4121", "transporte"],
    ["5814", "restaurantes"],
    ["5921", "licores"],
    ["7995", "apuestas"],
    ["1234", "otros"],
    ["", "sin_categoria"],
    ["abcd", "sin_categoria"],
    ["541", "sin_categoria"],
  ])("%s -> %s", (mcc, esperada) => {
    expect(categoriaDeMcc(mcc)).toBe(esperada);
  });
});
