import { describe, expect, it } from "vitest";
import { ayuda, pagos } from "./menu";

describe("ayuda (S-134)", () => {
  it("con el primer nombre del dueño", () => {
    expect(ayuda("Camilo Ríos")).toBe(
      "Así pagas con tu llave:\n" +
        "1. Tómale una foto al QR del comercio y mándamela aquí.\n" +
        "2. Si el QR no trae el valor, te pregunto cuánto es: escríbelo, por ejemplo 18500 o 18 mil.\n" +
        "3. Revisa el comercio y el valor, y toca Pagar.\n" +
        "Si un pago no te cabe, te ayudo a pedirle permiso a Camilo. Las reglas de tu llave solo las cambia Camilo.\n" +
        "También puedes escribir /cupo, /pagos o /ayuda.",
    );
  });

  it.each([null, "", "   "])("sin nombre (%j) usa 'quien te dio la llave'", (nombre) => {
    const t = ayuda(nombre);
    expect(t).toContain("pedirle permiso a quien te dio la llave.");
    expect(t).toContain("solo las cambia quien te dio la llave.");
  });
});

describe("pagos (S-134)", () => {
  it("nombre legible, sin comillas", () => {
    expect(pagos([{ creadoEn: "2026-11-27T20:00:00Z", comercioNombre: "TIENDA DON JOSE", montoCop: 35_000 }])).toBe(
      "Tus últimos pagos:\n27 nov · Tienda Don Jose · $35.000",
    );
  });
});
