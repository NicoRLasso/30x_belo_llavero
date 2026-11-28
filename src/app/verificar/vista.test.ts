import { describe, expect, it } from "vitest";
import { buscarPalabrasProhibidas } from "@/dominio/palabras-prohibidas";
import { pesos, vistaDe, type EstadoVista } from "./vista";

describe("pesos", () => {
  it("usa punto como separador de miles", () => {
    expect(pesos(35000)).toBe("$35.000");
    expect(pesos(1250000)).toBe("$1.250.000");
    expect(pesos(900)).toBe("$900");
  });
});

describe("vistaDe: textos exactos de S-168", () => {
  it("cargando", () => {
    expect(vistaDe({ estado: "cargando" })).toEqual({ titulo: "Un momento…", cuerpo: [], accion: null });
  });

  it("listo", () => {
    expect(
      vistaDe({ estado: "listo", comercio: "Tienda Don Jose", ciudad: "Pereira", montoCop: 35000, dueno: "Camilo Ríos", venceEn: "x" }),
    ).toEqual({
      titulo: "Confirma que eres tú",
      cuerpo: ["Vas a pagar $35.000 en Tienda Don Jose, Pereira.", "Se paga con la plata de Camilo Ríos."],
      accion: "confirmar",
    });
  });

  it("leyendo pasa a Confirmando el pago tras la espera", () => {
    expect(vistaDe({ estado: "leyendo", confirmando: true })).toEqual({ titulo: "Confirmando el pago…", cuerpo: [], accion: "leyendo" });
  });

  it("sin_enlace es neutro y no invita a pagar de nuevo", () => {
    expect(vistaDe({ estado: "sin_enlace" })).toEqual({
      titulo: "Vuelve al chat",
      cuerpo: ["Si ya confirmaste, tu comprobante está en Telegram. Si no, toca Pedir otro enlace en el chat."],
      accion: null,
    });
  });

  it("leyendo", () => {
    expect(vistaDe({ estado: "leyendo" })).toEqual({ titulo: "Leyendo…", cuerpo: [], accion: "leyendo" });
  });

  it("pagado", () => {
    expect(vistaDe({ estado: "pagado", comercio: "Tienda Don Jose", montoCop: 35000 })).toEqual({
      titulo: "Listo. Pagaste $35.000",
      cuerpo: ["En Tienda Don Jose. Tu comprobante ya está en el chat.", "Pago simulado.", "Vuelve a Telegram o cierra esta ventana."],
      accion: null,
    });
  });

  it("recotizado", () => {
    expect(vistaDe({ estado: "recotizado", comercio: "Tienda Don Jose", montoCop: 35000 })).toEqual({
      titulo: "Actualicé la cotización",
      cuerpo: ["El valor sigue siendo $35.000 en Tienda Don Jose. Confirma aquí otra vez (no hace falta tocar Pagar)."],
      accion: "confirmar",
    });
  });

  it("ya_pagado", () => {
    expect(vistaDe({ estado: "ya_pagado" })).toEqual({
      titulo: "Este pago ya se hizo",
      cuerpo: ["Tu comprobante está en el chat. Vuelve a Telegram."],
      accion: null,
    });
  });

  it("vencido", () => {
    expect(vistaDe({ estado: "vencido" })).toEqual({
      titulo: "Este enlace venció",
      cuerpo: ["Vuelve al chat y toca Pedir otro enlace."],
      accion: null,
    });
  });

  it("cancelado", () => {
    expect(vistaDe({ estado: "cancelado" })).toEqual({
      titulo: "Este pago se canceló",
      cuerpo: ["No se movió plata. Si quieres pagar, manda otra vez la foto del QR."],
      accion: null,
    });
  });

  it("no_permitido", () => {
    expect(vistaDe({ estado: "no_permitido" })).toEqual({
      titulo: "No se pudo hacer este pago",
      cuerpo: ["En el chat te expliqué por qué. No se movió plata."],
      accion: null,
    });
  });

  it("invalido y desactivado comparten texto", () => {
    const esperado = { titulo: "Este enlace no sirve", cuerpo: ["Vuelve al chat y toca Pedir otro enlace. Si no lo ves, manda otra vez la foto del QR."], accion: null };
    expect(vistaDe({ estado: "invalido" })).toEqual(esperado);
    expect(vistaDe({ estado: "desactivado" })).toEqual(esperado);
  });

  it("error ofrece reintentar", () => {
    expect(vistaDe({ estado: "error" })).toEqual({
      titulo: "No pude completar el pago",
      cuerpo: ["No se movió plata. Intenta de nuevo en unos segundos."],
      accion: "reintentar",
    });
  });

  it("los estados sin datos no incluyen ninguna cifra", () => {
    const sinDatos: EstadoVista[] = [
      { estado: "cargando" },
      { estado: "leyendo" },
      { estado: "leyendo", confirmando: true },
      { estado: "sin_enlace" },
      { estado: "ya_pagado" },
      { estado: "vencido" },
      { estado: "cancelado" },
      { estado: "no_permitido" },
      { estado: "invalido" },
      { estado: "desactivado" },
      { estado: "error" },
    ];
    for (const e of sinDatos) {
      const v = vistaDe(e);
      expect([v.titulo, ...v.cuerpo].join(" ")).not.toMatch(/\$\d/);
    }
  });

  it("ningún texto usa frases prohibidas", () => {
    const todos: EstadoVista[] = [
      { estado: "cargando" },
      { estado: "leyendo" },
      { estado: "leyendo", confirmando: true },
      { estado: "sin_enlace" },
      { estado: "listo", comercio: "Tienda Don Jose", ciudad: "Pereira", montoCop: 35000, dueno: "Camilo Ríos", venceEn: "x" },
      { estado: "pagado", comercio: "Tienda Don Jose", montoCop: 35000 },
      { estado: "recotizado", comercio: "Tienda Don Jose", montoCop: 35000 },
      { estado: "ya_pagado" },
      { estado: "vencido" },
      { estado: "cancelado" },
      { estado: "no_permitido" },
      { estado: "invalido" },
      { estado: "error" },
    ];
    for (const e of todos) {
      const v = vistaDe(e);
      expect(buscarPalabrasProhibidas([v.titulo, ...v.cuerpo].join(" "))).toEqual([]);
    }
  });
});
