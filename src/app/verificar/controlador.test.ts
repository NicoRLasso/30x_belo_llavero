import { describe, expect, it } from "vitest";
import type { FetchLike } from "./api";
import { crearControlador, estadoVistaDe, LECTURA_MS, LECTURA_REDUCIDA_MS, type Dependencias } from "./controlador";

const TOKEN = "A".repeat(43);

type Llamada = { ruta: string; cuerpo: unknown; init: Parameters<FetchLike>[1] };

/** Doble: responde con lo que diga `respuestas[ruta]` en orden; el ultimo valor se repite. */
function montar(
  respuestas: { estado: unknown[]; confirmar: unknown[] },
  opciones: { hash?: string; reducido?: boolean; falla?: boolean; fallaConfirmar?: boolean } = {},
) {
  const llamadas: Llamada[] = [];
  const reemplazos: string[] = [];
  const esperas: number[] = [];
  const indice = { estado: 0, confirmar: 0 };
  let liberar: () => void = () => {};
  const fetchDoble: FetchLike = async (ruta, init) => {
    llamadas.push({ ruta, cuerpo: JSON.parse(init.body), init });
    const clave = ruta.endsWith("/estado") ? "estado" : "confirmar";
    if (opciones.falla || (opciones.fallaConfirmar && clave === "confirmar")) throw new Error("sin red");
    const lista = respuestas[clave];
    const valor = lista[Math.min(indice[clave]++, lista.length - 1)];
    return { json: async () => valor };
  };
  const deps: Dependencias = {
    fetch: fetchDoble,
    hash: () => opciones.hash ?? `#${TOKEN}`,
    replaceState: (url) => reemplazos.push(url),
    // La animacion queda "en curso" hasta que el test llame a liberar().
    esperar: (ms) => {
      esperas.push(ms);
      return new Promise<void>((resolver) => {
        liberar = resolver;
      });
    },
    movimientoReducido: () => opciones.reducido ?? false,
  };
  const c = crearControlador(deps);
  const confirmaciones = () => llamadas.filter((l) => l.ruta === "/api/verificacion/confirmar");
  return { c, llamadas, reemplazos, esperas, confirmaciones, liberar: () => liberar() };
}

const LISTO = { estado: "listo", comercio: "Tienda Don Jose", ciudad: "Pereira", montoCop: 35000, dueno: "Camilo Ríos", venceEn: "2026-11-28T15:00:00Z" };
const PAGADO = { estado: "pagado", comercio: "Tienda Don Jose", montoCop: 35000 };
const RECOTIZADO = { estado: "recotizado", comercio: "Tienda Don Jose", montoCop: 35000 };
const tick = () => new Promise((r) => setTimeout(r, 0));

describe("token del fragmento", () => {
  it("va en el cuerpo y nunca en la URL de la petición, sin cookies ni referer", async () => {
    const { c, llamadas } = montar({ estado: [LISTO], confirmar: [PAGADO] });
    await c.iniciar();
    expect(llamadas).toHaveLength(1);
    const [l] = llamadas;
    expect(l?.ruta).toBe("/api/verificacion/estado");
    expect(l?.ruta).not.toContain(TOKEN);
    expect(l?.cuerpo).toEqual({ token: TOKEN });
    expect(l?.init.credentials).toBe("omit");
    expect(l?.init.referrerPolicy).toBe("no-referrer");
    expect(l?.init.cache).toBe("no-store");
  });

  it("tras leerlo, replaceState deja la ruta sin # (antes de la primera petición)", async () => {
    const { c, reemplazos } = montar({ estado: [LISTO], confirmar: [PAGADO] });
    const lista = c.iniciar();
    expect(reemplazos).toEqual(["/verificar"]);
    await lista;
    expect(reemplazos).toEqual(["/verificar"]);
  });

  it("iniciar es idempotente (React StrictMode)", async () => {
    const { c, llamadas, reemplazos } = montar({ estado: [LISTO], confirmar: [PAGADO] });
    await c.iniciar();
    await c.iniciar();
    expect(llamadas).toHaveLength(1);
    expect(reemplazos).toHaveLength(1);
  });

  it("sin fragmento: mensaje neutro y ninguna petición", async () => {
    for (const hash of ["", "#"]) {
      const { c, llamadas } = montar({ estado: [LISTO], confirmar: [PAGADO] }, { hash });
      await c.iniciar();
      expect(llamadas).toHaveLength(0);
      expect(c.pantalla()).toEqual({ tipo: "sin_enlace" });
    }
  });

  it("mal formado: enlace inválido y ninguna petición", async () => {
    for (const hash of ["#corto", `#${"!".repeat(43)}`]) {
      const { c, llamadas } = montar({ estado: [LISTO], confirmar: [PAGADO] }, { hash });
      await c.iniciar();
      expect(llamadas).toHaveLength(0);
      expect(c.pantalla()).toEqual({ tipo: "final", respuesta: { estado: "invalido" } });
    }
  });

  it("sin fragmento no toca la barra de direcciones", async () => {
    const { c, reemplazos } = montar({ estado: [LISTO], confirmar: [] }, { hash: "" });
    await c.iniciar();
    expect(reemplazos).toEqual([]);
  });
});

describe("flujo de confirmación", () => {
  it("listo, leyendo (1,2 s), pagado", async () => {
    const m = montar({ estado: [LISTO], confirmar: [PAGADO] });
    await m.c.iniciar();
    expect(m.c.pantalla()).toMatchObject({ tipo: "listo", recotizado: false });
    const fin = m.c.confirmar();
    expect(m.c.pantalla()).toEqual({ tipo: "leyendo", enviando: false });
    expect(m.esperas).toEqual([LECTURA_MS]);
    expect(m.confirmaciones()).toHaveLength(0); // la confirmación sale DESPUÉS de la animación
    m.liberar();
    await fin;
    expect(m.confirmaciones()).toHaveLength(1);
    expect(m.confirmaciones()[0]?.cuerpo).toEqual({ token: TOKEN });
    expect(m.c.pantalla()).toEqual({ tipo: "pagado", comercio: "Tienda Don Jose", montoCop: 35000 });
  });

  it("con movimiento reducido la lectura dura 600 ms", async () => {
    const m = montar({ estado: [LISTO], confirmar: [PAGADO] }, { reducido: true });
    await m.c.iniciar();
    void m.c.confirmar();
    expect(m.esperas).toEqual([LECTURA_REDUCIDA_MS]);
  });

  it("dos toques rápidos producen una sola llamada a confirmar", async () => {
    const m = montar({ estado: [LISTO], confirmar: [PAGADO] });
    await m.c.iniciar();
    const a = m.c.confirmar();
    const b = m.c.confirmar();
    const c3 = m.c.confirmar();
    m.liberar();
    await Promise.all([a, b, c3]);
    await tick();
    expect(m.confirmaciones()).toHaveLength(1);
    expect(m.esperas).toHaveLength(1);
  });

  it("confirmar antes de estar listo no hace nada", async () => {
    const m = montar({ estado: [{ estado: "vencido" }], confirmar: [PAGADO] });
    await m.c.confirmar();
    await m.c.iniciar();
    await m.c.confirmar();
    expect(m.confirmaciones()).toHaveLength(0);
  });

  it("recotizado vuelve a mostrar el botón y el segundo toque llama otra vez", async () => {
    const m = montar({ estado: [LISTO], confirmar: [RECOTIZADO, PAGADO] });
    await m.c.iniciar();
    const primero = m.c.confirmar();
    m.liberar();
    await primero;
    expect(m.c.pantalla()).toMatchObject({ tipo: "listo", recotizado: true });
    expect(estadoVistaDe(m.c.pantalla())).toEqual({ estado: "recotizado", comercio: "Tienda Don Jose", montoCop: 35000 });
    expect(m.confirmaciones()).toHaveLength(1);
    const segundo = m.c.confirmar();
    m.liberar();
    await segundo;
    expect(m.confirmaciones()).toHaveLength(2);
    expect(m.c.pantalla().tipo).toBe("pagado");
  });

  it("error ofrece reintentar con el mismo token y luego paga", async () => {
    const m = montar({ estado: [LISTO], confirmar: [{ estado: "error" }, PAGADO] });
    await m.c.iniciar();
    const a = m.c.confirmar();
    m.liberar();
    await a;
    expect(m.c.pantalla()).toEqual({ tipo: "error", reintento: "confirmacion" });
    const b = m.c.reintentar();
    m.liberar();
    await b;
    expect(m.confirmaciones().map((l) => l.cuerpo)).toEqual([{ token: TOKEN }, { token: TOKEN }]);
    expect(m.c.pantalla().tipo).toBe("pagado");
  });

  it("estados finales del servidor al confirmar", async () => {
    for (const estado of ["ya_pagado", "vencido", "cancelado", "no_permitido", "invalido", "desactivado"] as const) {
      const m = montar({ estado: [LISTO], confirmar: [{ estado }] });
      await m.c.iniciar();
      const f = m.c.confirmar();
      m.liberar();
      await f;
      expect(m.c.pantalla()).toEqual({ tipo: "final", respuesta: { estado } });
    }
  });
});

describe("consulta y red", () => {
  it("estados sin datos desde la consulta", async () => {
    for (const estado of ["ya_pagado", "vencido", "cancelado", "invalido", "desactivado"] as const) {
      const m = montar({ estado: [{ estado }], confirmar: [] });
      await m.c.iniciar();
      expect(m.c.pantalla()).toEqual({ tipo: "final", respuesta: { estado } });
    }
  });

  it("fallo de red al consultar: error que reintenta la consulta, no el pago", async () => {
    const m = montar({ estado: [LISTO], confirmar: [PAGADO] }, { falla: true });
    await m.c.iniciar();
    expect(m.c.pantalla()).toEqual({ tipo: "error", reintento: "consulta" });
    await m.c.reintentar();
    expect(m.confirmaciones()).toHaveLength(0);
    expect(m.llamadas).toHaveLength(2);
  });

  it("fallo de red al confirmar: error con reintento de confirmación", async () => {
    const m = montar({ estado: [LISTO], confirmar: [PAGADO] }, { fallaConfirmar: true });
    await m.c.iniciar();
    const f = m.c.confirmar();
    m.liberar();
    await f;
    expect(m.c.pantalla()).toEqual({ tipo: "error", reintento: "confirmacion" });
  });

  it("respuesta con forma inesperada se trata como error", async () => {
    const m = montar({ estado: [{ estado: "listo", comercio: 5 }], confirmar: [] });
    await m.c.iniciar();
    expect(m.c.pantalla()).toEqual({ tipo: "error", reintento: "consulta" });
    const n = montar({ estado: [LISTO], confirmar: [{ estado: "pagado" }] });
    await n.c.iniciar();
    const f = n.c.confirmar();
    n.liberar();
    await f;
    expect(n.c.pantalla()).toEqual({ tipo: "error", reintento: "confirmacion" });
  });

  it("avisa a los suscriptores en cada cambio", async () => {
    const m = montar({ estado: [LISTO], confirmar: [PAGADO] });
    let avisos = 0;
    const baja = m.c.suscribir(() => avisos++);
    await m.c.iniciar();
    const antes = avisos;
    expect(antes).toBeGreaterThan(0);
    baja();
    const f = m.c.confirmar();
    m.liberar();
    await f;
    expect(avisos).toBe(antes);
  });
});
