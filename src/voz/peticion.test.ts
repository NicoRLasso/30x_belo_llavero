import { describe, expect, it, vi } from "vitest";
import {
  armarPeticionVoz,
  enmascarar,
  ejecutar,
  leerArgumentos,
  leerConfig,
  leerSegmentos,
  type Dependencias,
} from "./peticion";

const CLAVE = "sk_abcdef0123456789abcdef0123456789abcdef01";
const ENV = {
  ELEVENLABS_API_KEY: CLAVE,
  ELEVENLABS_VOICE_ID: "VoiceId1234567890ab",
  ELEVENLABS_MODEL_ID: "eleven_v4",
  ELEVENLABS_LANGUAGE_CODE: "es",
  ELEVENLABS_LOCALE: "es-CO",
};
const SEGS = JSON.stringify([
  { id: "p01-gancho", texto: "Hola, esto es una prueba." },
  { id: "p02-demo", texto: "Segundo segmento del guion." },
]);

interface Llamada {
  url: string;
  method: string;
  headers: Record<string, string>;
  body?: string;
}

function montar(opts: {
  cuota?: { character_count: number; character_limit: number };
  statusVoz?: number;
  cuerpoError?: string;
  existentes?: string[];
}) {
  const llamadas: Llamada[] = [];
  const salida: string[] = [];
  const escritos: string[] = [];
  const existentes = new Set(opts.existentes ?? []);
  const redirects: string[] = [];
  const carpetas: string[] = [];
  const deps: Dependencias = {
    fetchFn: (url, init) => {
      redirects.push(init.redirect);
      llamadas.push({ url, method: init.method, headers: init.headers, body: init.body });
      if (url.endsWith("/v1/user/subscription")) {
        return Promise.resolve(Response.json(opts.cuota ?? { character_count: 0, character_limit: 100000 }));
      }
      if ((opts.statusVoz ?? 200) !== 200) {
        return Promise.resolve(new Response(opts.cuerpoError ?? "{}", { status: opts.statusVoz }));
      }
      return Promise.resolve(new Response(new Uint8Array(32000)));
    },
    existe: (r) => Promise.resolve(existentes.has(r)),
    leer: () => Promise.resolve(SEGS),
    escribir: (r) => {
      escritos.push(r);
      existentes.add(r);
      return Promise.resolve();
    },
    crearCarpeta: (r) => {
      carpetas.push(r);
      return Promise.resolve();
    },
    esperar: () => Promise.resolve(),
    log: (l) => salida.push(l),
  };
  return { deps, llamadas, salida, escritos, redirects, carpetas };
}

describe("configuración", () => {
  it("nombra la variable que falta, sin valores", () => {
    expect(() => leerConfig({ ...ENV, ELEVENLABS_VOICE_ID: undefined })).toThrow(/ELEVENLABS_VOICE_ID/);
    try {
      leerConfig({ ...ENV, ELEVENLABS_VOICE_ID: undefined });
    } catch (e) {
      expect(String(e)).not.toContain(CLAVE);
    }
  });
  it("rechaza un modelo fuera de la documentación nombrándolo y listando los válidos", () => {
    expect(() => leerConfig({ ...ENV, ELEVENLABS_MODEL_ID: "eleven_v9" })).toThrow(/eleven_v9[\s\S]*eleven_v4/);
  });
});

describe("petición", () => {
  it("usa ruta fija https, cabecera xi-api-key y cuerpo solo con texto, modelo e idioma", () => {
    const p = armarPeticionVoz(leerConfig(ENV), "Hola");
    expect(p.url).toBe("https://api.elevenlabs.io/v1/text-to-speech/VoiceId1234567890ab?output_format=mp3_44100_128");
    expect(p.init.method).toBe("POST");
    expect(p.init.headers["xi-api-key"]).toBe(CLAVE);
    expect(JSON.parse(p.init.body ?? "{}")).toEqual({ text: "Hola", model_id: "eleven_v4", language_code: "es" });
  });
});

describe("segmentos", () => {
  it("valida forma, ids repetidos y JSON roto", () => {
    expect(leerSegmentos(SEGS)).toHaveLength(2);
    expect(() => leerSegmentos("no es json")).toThrow(/JSON/);
    expect(() => leerSegmentos("[]")).toThrow(/segmentos/);
    expect(() => leerSegmentos('[{"id":"A b","texto":"x"}]')).toThrow(/id/);
    expect(() => leerSegmentos('[{"id":"a","texto":" "}]')).toThrow(/texto/);
    expect(() => leerSegmentos('[{"id":"a","texto":"x"},{"id":"a","texto":"y"}]')).toThrow(/repetido/);
  });
});

describe("argumentos", () => {
  it("lee --prueba con y sin frase, ignora el separador --", () => {
    expect(leerArgumentos(["--", "--prueba", "Hola."])).toMatchObject({ prueba: true, fraseprueba: "Hola." });
    expect(leerArgumentos(["--prueba"])).toMatchObject({ prueba: true, fraseprueba: null });
    expect(() => leerArgumentos(["--prueba", "x".repeat(201)])).toThrow(/pasa de/);
    expect(() => leerArgumentos(["--otra"])).toThrow(/desconocido/);
  });
});

describe("enmascarar", () => {
  it("reemplaza la clave y cadenas con forma de clave", () => {
    expect(enmascarar(`error con ${CLAVE} dentro`, CLAVE)).not.toContain(CLAVE);
    expect(enmascarar("otra sk_zzzzzzzzzzzzzzzz fin", undefined)).toBe("otra *** fin");
  });
});

describe("ejecución", () => {
  it("aborta con Cuota insuficiente y no hace ninguna petición de voz", async () => {
    const m = montar({ cuota: { character_count: 99990, character_limit: 100000 } });
    await expect(ejecutar(m.deps, ENV, [])).rejects.toThrow(/Cuota insuficiente: faltan \d+ caracteres, quedan 10\./);
    expect(m.llamadas.every((l) => l.url.endsWith("/v1/user/subscription"))).toBe(true);
    expect(m.escritos).toHaveLength(0);
    expect(m.carpetas).toHaveLength(0);
  });

  it("pasa redirect: error en la consulta de cuota y en la voz", async () => {
    const m = montar({});
    await ejecutar(m.deps, ENV, []);
    expect(m.redirects.length).toBe(3);
    expect(new Set(m.redirects)).toEqual(new Set(["error"]));
  });

  it("rechaza un segmento de un millón de caracteres antes de cualquier petición", async () => {
    const m = montar({});
    m.deps.leer = () => Promise.resolve(JSON.stringify([{ id: "a", texto: "x".repeat(1_000_000) }]));
    await expect(ejecutar(m.deps, ENV, [])).rejects.toThrow(/demasiado largo/);
    expect(m.llamadas).toHaveLength(0);
  });

  it("rechaza un guion cuyo total pasa del tope", () => {
    const segs = Array.from({ length: 7 }, (_, i) => ({ id: `s${i}`, texto: "x".repeat(1900) }));
    expect(() => leerSegmentos(JSON.stringify(segs))).toThrow(/en total/);
  });

  it("genera dos MP3 y una segunda corrida no llama a la API", async () => {
    const m = montar({});
    await ejecutar(m.deps, ENV, []);
    expect(m.escritos).toEqual([".media/voz/p01-gancho.mp3", ".media/voz/p02-demo.mp3"]);
    const n = m.llamadas.length;
    await ejecutar(m.deps, ENV, []);
    expect(m.llamadas).toHaveLength(n);
  });

  it("--prueba no consulta cuota y escribe prueba.mp3", async () => {
    const m = montar({});
    await ejecutar(m.deps, ENV, ["--prueba", "Hola."]);
    expect(m.llamadas).toHaveLength(1);
    expect(m.escritos).toEqual([".media/voz/prueba.mp3"]);
  });

  it("un error de la API se reporta con código y mensaje enmascarado y recortado", async () => {
    const m = montar({ statusVoz: 401, cuerpoError: `clave ${CLAVE} inválida ${"x".repeat(500)}` });
    const err = String(await ejecutar(m.deps, ENV, ["--prueba"]).catch((e: unknown) => e));
    expect(err).toContain("HTTP 401");
    expect(err).not.toContain(CLAVE);
    expect(err.length).toBeLessThan(300);
  });

  it("reintenta una sola vez ante 429", async () => {
    const m = montar({ statusVoz: 429, cuerpoError: "{}" });
    await expect(ejecutar(m.deps, ENV, ["--prueba"])).rejects.toThrow(/HTTP 429/);
    expect(m.llamadas).toHaveLength(2);
  });

  it("ningún console.* recibe la clave en una corrida completa", async () => {
    const espías = (["log", "error", "warn", "info", "debug"] as const).map((k) => vi.spyOn(console, k).mockImplementation(() => undefined));
    const m = montar({});
    await ejecutar({ ...m.deps, log: (l) => console.log(l) }, ENV, []);
    await ejecutar(m.deps, ENV, ["--prueba"]).catch(() => undefined);
    for (const e of espías) {
      expect(JSON.stringify(e.mock.calls)).not.toContain(CLAVE);
      e.mockRestore();
    }
    expect(m.salida.join("\n")).not.toContain(CLAVE);
  });
});
