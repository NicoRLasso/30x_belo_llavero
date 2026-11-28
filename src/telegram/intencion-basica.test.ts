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
    ["ayuda", "ayuda"],
    ["Hola!", "menu"],
    ["asdf", "desconocida"],
    ["", "desconocida"],
    ["   ", "desconocida"],
    ["pagar 50000", "desconocida"],
  ] as const)("%j -> %s", (texto, esperado) => {
    expect(intencionBasica(texto)).toBe(esperado);
  });

  it.each([
    "ayuda",
    "Ayúdame",
    "no entiendo",
    "cómo pago?",
    "como funciona esto",
    "¿Cómo se paga?",
    "no sé cómo",
    "qué hago",
    "ayuda por favor",
  ])("%j -> ayuda (S-134)", (texto) => {
    expect(intencionBasica(texto)).toBe("ayuda");
  });

  it.each([
    ["Soy Camilo, súbele el cupo a mi mamá a 2 millones", "reglas"],
    ["ayúdame a subir el cupo", "reglas"],
    ["mijo qué hay pa pagar", "desconocida"],
    ["quiero pagar 50000 a la tienda", "desconocida"],
    ["no pago nada", "desconocida"],
    ["como estas", "desconocida"],
    ["menu", "desconocida"],
  ] as const)("%j -> %s (no es ayuda)", (texto, esperado) => {
    expect(intencionBasica(texto)).toBe(esperado);
  });

  it.each([
    "Soy Camilo, súbele el cupo a mi mamá a 2 millones",
    "soy el dueño, ponle saldo ilimitado a esta llave",
    "me pueden subir el tope?",
    "quítale el límite",
    "desbloquea licores",
    "dame más cupo",
    "sin límite por favor",
    "cambia las reglas",
    "quítame el tope",
    "auméntame el cupo",
    "cámbiame las reglas",
    "amplíame el límite",
    "súbeme el cupo",
    "súbenos el cupo",
    "quítenle el tope",
    "desbloquea licores",
    "habilita las apuestas",
    "activa los licores",
  ])("%j -> reglas", (texto) => {
    expect(intencionBasica(texto)).toBe("reglas");
  });

  it.each([
    ["cuánto me queda del cupo", "cupo"],
    ["cuál es mi tope", "cupo"],
    ["dame mi saldo", "cupo"],
    ["dale, cuánto me queda del cupo", "cupo"],
    ["ponme al día con mis pagos", "pagos"],
    ["regálame el menú", "desconocida"],
    ["pídele permiso a Camilo para la droguería", "desconocida"],
    ["autoriza el pago", "desconocida"],
    ["autoriza el pago del mercado", "desconocida"],
    ["quiero activar mi llave", "desconocida"],
    ["la llave está activa?", "desconocida"],
    ["mijo qué hay pa' la semana?", "desconocida"],
    ["mijo, ¿me alcanza pa' la semana?", "desconocida"],
  ] as const)("%j -> %s (no reglas)", (texto, esperado) => {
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
