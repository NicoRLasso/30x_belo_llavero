import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { buscarPalabrasProhibidas } from "@/dominio/palabras-prohibidas";
import type { Pantalla } from "./controlador";
import { Tarjeta } from "./Tarjeta";
import { LINEA_DEMO, TEXTO_BOTON } from "./vista";

function html(p: Pantalla): string {
  return renderToStaticMarkup(createElement(Tarjeta, { pantalla: p }));
}

/** Texto visible: las etiquetas se quitan y los bloques quedan separados por espacio. */
function visible(h: string): string {
  return h
    .replace(/<\/(p|h1|button|section)>/g, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

const LISTO: Pantalla = {
  tipo: "listo",
  recotizado: false,
  datos: { comercio: "Tienda Don Jose", ciudad: "Pereira", montoCop: 35000, dueno: "Camilo Ríos" },
};

describe("Tarjeta: estado listo", () => {
  const h = html(LISTO);
  const texto = visible(h);

  it("muestra comercio, ciudad, monto y dueño", () => {
    expect(texto).toContain("Confirma que eres tú");
    expect(texto).toContain("Vas a pagar $35.000 en Tienda Don Jose, Pereira.");
    expect(texto).toContain("Se paga con la plata de Camilo Ríos.");
  });

  it("trae el botón principal habilitado y la línea del pie", () => {
    expect(h).toMatch(new RegExp(`<button[^>]*type="button"[^>]*>${TEXTO_BOTON}</button>`));
    expect(h).not.toMatch(/<button[^>]*\sdisabled(=|>)/);
    expect(texto).toContain(LINEA_DEMO);
  });

  it("no muestra etiqueta de prototipo ámbar y el título es región aria-live", () => {
    expect(h).not.toMatch(/aviso-fondo|aviso-texto|aviso-claro/);
    expect(texto).not.toMatch(/^Prototipo/);
    expect(h).toMatch(/<h1[^>]*aria-live="polite"/);
  });

  it("el icono es decorativo", () => {
    expect(h).toMatch(/<span aria-hidden="true"/);
  });

  it("no usa frases prohibidas", () => {
    expect(buscarPalabrasProhibidas(texto)).toEqual([]);
  });
});

describe("Tarjeta: otros estados", () => {
  it("leyendo deshabilita el botón", () => {
    const h = html({ tipo: "leyendo", enviando: false });
    expect(visible(h)).toContain("Leyendo…");
    expect(h).toMatch(/<button[^>]*\sdisabled(=|>)/);
  });

  it("leyendo nunca muestra el visto verde, ni con la petición en camino", () => {
    for (const enviando of [false, true]) {
      const h = html({ tipo: "leyendo", enviando });
      expect(h).not.toContain("bg-menta");
      expect(h).not.toContain("M5 12.5l4.5 4.5L19 7.5");
      expect(h).toContain("animate-pulse");
    }
  });

  it("pagado sí muestra el visto verde", () => {
    expect(html({ tipo: "pagado", comercio: "Tienda Don Jose", montoCop: 35000 })).toContain("bg-menta");
  });

  it("sin enlace: Vuelve al chat, sin botón", () => {
    const h = html({ tipo: "sin_enlace" });
    expect(visible(h)).toContain("Vuelve al chat");
    expect(visible(h)).toContain("Si ya confirmaste, tu comprobante está en Telegram.");
    expect(h).not.toContain("<button");
  });

  it("pagado no tiene botón y dice que es simulado", () => {
    const h = html({ tipo: "pagado", comercio: "Tienda Don Jose", montoCop: 35000 });
    expect(visible(h)).toContain("Listo. Pagaste $35.000");
    expect(visible(h)).toContain("Pago simulado.");
    expect(h).not.toContain("<button");
  });

  it("error ofrece Intentar de nuevo", () => {
    expect(visible(html({ tipo: "error", reintento: "confirmacion" }))).toContain("Intentar de nuevo");
  });

  it("el pie aparece siempre", () => {
    for (const p of [{ tipo: "cargando" }, { tipo: "final", respuesta: { estado: "vencido" } }] satisfies Pantalla[]) {
      expect(visible(html(p))).toContain(LINEA_DEMO);
    }
  });
});

describe("pagina sin cookies ni almacenamiento", () => {
  it("ningún archivo de src/app/verificar usa cookies ni almacenamiento del navegador", () => {
    const carpeta = __dirname;
    // Partido en trozos para que el grep de la spec no encuentre este propio test.
    const prohibido = new RegExp(["local", "session"].map((x) => `${x}Storage`).join("|") + "|document\\.coo" + "kie|dangerouslySetInner" + "HTML|indexed" + "DB");
    for (const nombre of readdirSync(carpeta)) {
      if (nombre.endsWith(".test.ts")) continue;
      const contenido = readFileSync(join(carpeta, nombre), "utf8");
      expect(contenido, nombre).not.toMatch(prohibido);
    }
  });

  it("page.tsx no lee cookies, cabeceras ni variables de entorno", () => {
    const pagina = readFileSync(join(__dirname, "page.tsx"), "utf8");
    expect(pagina).not.toMatch(/cookies\(|headers\(|process\.env/);
    expect(pagina).toMatch(/index: false/);
    expect(pagina).toMatch(/referrer: "no-referrer"/);
  });
});
