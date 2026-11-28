import { describe, expect, it } from "vitest";
import { nombreParaMostrar as f } from "./nombre-comercio";

describe("nombreParaMostrar", () => {
  it("todo en mayúsculas pasa a mayúscula inicial por palabra", () => {
    expect(f("TIENDA DON JOSE")).toBe("Tienda Don Jose");
    expect(f("PEREIRA")).toBe("Pereira");
  });
  it("conserva las tildes que ya trae", () => {
    expect(f("FARMACIA SAN JOSÉ")).toBe("Farmacia San José");
    expect(f("CAFÉ DEL PARQUE")).toBe("Café del Parque");
    expect(f("ÁLVARO Y ÑAÑO")).toBe("Álvaro y Ñaño");
  });
  it("conectores en minúscula salvo al inicio", () => {
    expect(f("PANADERIA DE LA ESQUINA")).toBe("Panaderia de la Esquina");
    expect(f("LA ESQUINA DE DON PEPE")).toBe("La Esquina de Don Pepe");
    expect(f("DEL VALLE")).toBe("Del Valle");
  });
  it("números y siglas con dígitos", () => {
    expect(f("DROGUERIA LA 14")).toBe("Drogueria la 14");
    expect(f("D1")).toBe("D1");
    expect(f("TIENDA D1 N 25")).toBe("Tienda D1 N 25");
    expect(f("123")).toBe("123");
  });
  it("guion y punto", () => {
    expect(f("SAN-JOSE")).toBe("San-Jose");
    expect(f("AV. BOLIVAR")).toBe("Av. Bolivar");
  });
  it("si ya trae minúsculas no lo toca", () => {
    expect(f("Tienda Don José")).toBe("Tienda Don José");
    expect(f("tienda de don jose")).toBe("tienda de don jose");
    expect(f("Tienda DON JOSE")).toBe("Tienda DON JOSE");
  });
  it("cadena vacía o sin letras", () => {
    expect(f("")).toBe("");
    expect(f("  ")).toBe("  ");
    expect(f("14-15")).toBe("14-15");
  });
  it("conserva los espacios", () => {
    expect(f("TIENDA  DON JOSE")).toBe("Tienda  Don Jose");
  });
});
