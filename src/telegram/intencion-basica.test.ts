import { describe, expect, it } from "vitest";
import { intencionBasica } from "./intencion-basica";

const FRASES_NO_AYUDA = [
  "ayuda médica",
  "es la ayuda del mes",
  "es para ayuda de mi nieta",
  "la ayuda de mi hijo",
  "mi hija me ayuda",
  "ayuda a mi vecina",
  "ayuda social",
  "pa la ayuda",
  "cómo pago el gas",
  "cómo pago la luz",
  "como se paga la luz",
  "como funciona el bus",
  "como funciona la droguería",
  "no entiendo la factura",
  "no entiendo nada del recibo",
  "no entiendo por qué",
  "no sé cómo agradecerle",
  "que hago con el cambio",
  "qué hago mañana",
];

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

  it.each(FRASES_NO_AYUDA)("%j no es ayuda (S-134)", (texto) => {
    expect(intencionBasica(texto)).toBe("desconocida");
  });

  it.each(["ayúdame por favor", "Ayuda, mijo", "ayudeme", "necesito ayuda", "no entendí", "no sé qué hacer", "como funciona"])(
    "%j -> ayuda (frase cerrada con cortesía)",
    (texto) => {
      expect(intencionBasica(texto)).toBe("ayuda");
    },
  );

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
    ["pídele permiso a Camilo para la droguería", "permiso"],
    ["autoriza el pago", "permiso"],
    ["autoriza el pago del mercado", "permiso"],
    ["quiero activar mi llave", "desconocida"],
    ["la llave está activa?", "desconocida"],
    ["mijo qué hay pa' la semana?", "desconocida"],
    ["mijo, ¿me alcanza pa' la semana?", "desconocida"],
  ] as const)("%j -> %s (no reglas)", (texto, esperado) => {
    expect(intencionBasica(texto)).toBe(esperado);
  });

  it.each([
    ["pide permiso", "permiso"],
    ["pídele permiso a Camilo", "permiso"],
    ["Pídele permiso a Camilo, mijo", "permiso"],
    ["pedir permiso", "permiso"],
    ["necesito permiso", "permiso"],
    ["quiero pedir permiso", "permiso"],
    ["pidele permiso por favor", "permiso"],
    ["PIDE PERMISO", "permiso"],
    ["déjame pasar el pago", "permiso"],
    ["déjame pasar el pago de la droguería", "permiso"],
    ["dejame pagar", "permiso"],
    ["que me deje pagar", "permiso"],
    ["me podrías dejar pasar el pago grande de la droguería", "permiso"],
    ["pídele que apruebe", "permiso"],
    ["pidele que autorice el pago", "permiso"],
    ["autoriza el pago", "permiso"],
    ["pídele permiso a Camilo para la droguería", "permiso"],
    ["súbele el cupo", "reglas"],
    ["quítame el tope", "reglas"],
    ["pídele a Camilo que me suba el cupo", "reglas"],
    ["necesito permiso para subir el tope", "reglas"],
    ["autoriza el cupo", "reglas"],
    ["ayuda", "ayuda"],
    ["necesito ayuda", "ayuda"],
    ["cómo pago", "ayuda"],
    ["cuánto me queda", "cupo"],
    ["mis pagos", "pagos"],
    ["mijo qué hay pa' la semana?", "desconocida"],
    ["permiso", "desconocida"],
    ["permiso de trabajo", "desconocida"],
    ["con permiso", "desconocida"],
    ["pagar 50000", "desconocida"],
    ["deja la bolsa ahí", "desconocida"],
    ["quiero pagar 50000 a la tienda", "desconocida"],
    ["no pago nada", "desconocida"],
  ] as const)("frase de permiso %j -> %s", (texto, esperado) => {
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
