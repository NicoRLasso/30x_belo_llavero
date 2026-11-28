import { describe, expect, it } from "vitest";
import { intencionBasica } from "./intencion-basica";

describe("intencionBasica", () => {
  it.each([
    ["Cuánto me queda?", "cupo"],
    ["CUANTO ME QUEDA", "cupo"],
    ["cuál es mi cupo", "cupo"],
    ["¿saldo?", "cupo"],
    ["mis pagos", "pagos"],
    ["Movimientos", "pagos"],
    ["ayuda", "menu"],
    ["Hola!", "menu"],
    ["asdf", "desconocida"],
    ["", "desconocida"],
    ["   ", "desconocida"],
    ["pagar 50000", "desconocida"],
  ] as const)("%j -> %s", (texto, esperado) => {
    expect(intencionBasica(texto)).toBe(esperado);
  });

  it("no busca dentro de otras palabras", () => {
    expect(intencionBasica("holandesa")).toBe("desconocida");
    expect(intencionBasica("cuantos")).toBe("desconocida");
  });

  it("texto muy largo o con símbolos no lanza", () => {
    expect(intencionBasica("x".repeat(100_000))).toBe("desconocida");
    expect(intencionBasica("*_`~<>\\\u0000‮")).toBe("desconocida");
    expect(intencionBasica(`${"x ".repeat(1000)}saldo`)).toBe("desconocida");
  });
});
