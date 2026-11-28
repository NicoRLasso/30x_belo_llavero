import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  type ConexionSql,
  MIGRACION_CRON,
  apagar,
  encender,
  claveDeUrl,
  conexionPsql,
  estado,
  redactar,
  secretosDelEntorno,
  veredicto,
} from "./esperas-interruptor";

const SECRETO = "s3cr3to-de-prueba-con-mas-de-32-caracteres-xyz";
const URL_DB = "postgresql://postgres.ref:cl%40ve-super-privada@aws-0-us-west-2.pooler.supabase.com:5432/postgres?sslmode=require";

interface Respuesta {
  status_code: number | null;
  timed_out: boolean | null;
  error_msg: string | null;
  created: string;
}

/** Doble de la base: un `cron.job` en memoria y respuestas fijas de pg_net. */
function baseFalsa(opciones: { cron?: boolean; trabajos?: number; respuestas?: Respuesta[]; ruido?: string } = {}) {
  const estadoBase = { trabajos: opciones.trabajos ?? 0 };
  const sentencias: string[] = [];
  const archivos: string[] = [];
  const cron = opciones.cron ?? true;
  const conexion: ConexionSql = {
    async consultar(sql) {
      sentencias.push(sql);
      if (sql.includes("to_regclass")) return JSON.stringify({ cron, net: cron });
      if (sql.includes("cron.unschedule")) {
        const quitados = estadoBase.trabajos;
        estadoBase.trabajos = 0;
        return JSON.stringify({ quitados });
      }
      if (sql.includes("from cron.job ")) {
        return JSON.stringify(
          Array.from({ length: estadoBase.trabajos }, (_, i) => ({ jobid: i + 1, schedule: "* * * * *", active: true })),
        );
      }
      if (sql.includes("cron.job_run_details")) {
        return JSON.stringify([
          { status: "succeeded", start_time: "2026-11-28T20:00:00+00:00", return_message: opciones.ruido ?? "1 row" },
        ]);
      }
      if (sql.includes("net._http_response")) return JSON.stringify(opciones.respuestas ?? []);
      throw new Error(`sentencia no esperada: ${sql}`);
    },
    async aplicarArchivo(ruta) {
      archivos.push(ruta);
      estadoBase.trabajos = 1;
      return "BEGIN\nDO\nDO\n 7\nCOMMIT\n";
    },
  };
  return { conexion, sentencias, archivos, estadoBase };
}

const r = (status_code: number | null, extra: Partial<Respuesta> = {}): Respuesta => ({
  status_code,
  timed_out: false,
  error_msg: null,
  created: "2026-11-28T20:01:00+00:00",
  ...extra,
});

describe("estado", () => {
  it("con tres 200 dice activo y que todo responde bien", async () => {
    const { conexion } = baseFalsa({ trabajos: 1, respuestas: [r(200), r(200), r(200)] });
    const s = await estado(conexion);
    expect(s).toContain("ACTIVO (* * * * *)");
    expect(s).toContain("las 3 últimas llamadas respondieron 200");
    expect(s).not.toContain("FALLA");
  });

  it("distingue un 401 de un 200 aunque pg_cron diga succeeded", async () => {
    const { conexion } = baseFalsa({ trabajos: 1, respuestas: [r(401), r(200)] });
    const s = await estado(conexion);
    expect(s).toContain("401  FALLA: la ruta rechazó el secreto");
    expect(s).toContain("HAY FALLAS");
    expect(s).toContain("succeeded");
    expect(s).not.toContain("respondieron 200");
  });

  it("marca expiración y 503 como fallas", () => {
    expect(veredicto([r(null, { timed_out: true })])).toBe("falla");
    expect(veredicto([r(503)])).toBe("falla");
    expect(veredicto([r(200, { error_msg: "x" })])).toBe("falla");
    expect(veredicto([])).toBe("sin-respuestas");
    expect(veredicto([r(200)])).toBe("ok");
  });

  it("sin trabajo dice inactivo; sin pg_cron no consulta cron.job", async () => {
    expect(await estado(baseFalsa({ trabajos: 0 }).conexion)).toContain("INACTIVO");
    const sin = baseFalsa({ cron: false });
    expect(await estado(sin.conexion)).toContain("pg_cron no está instalado");
    expect(sin.sentencias.some((q) => q.includes("from cron.job"))).toBe(false);
  });

  it("nunca pide cabeceras ni cuerpos de las respuestas, ni lee Vault o la cola", async () => {
    const { conexion, sentencias } = baseFalsa({ trabajos: 1, respuestas: [r(200)] });
    await estado(conexion);
    await apagar(conexion);
    const todo = sentencias.join("\n");
    expect(todo).not.toMatch(/\bheaders\b|\bcontent\b|decrypted_secret|http_request_queue|vault\./);
  });
});

describe("apagar", () => {
  it("es idempotente: la segunda vez dice 'ya estaba apagado'", async () => {
    const base = baseFalsa({ trabajos: 1 });
    expect(await apagar(base.conexion)).toBe("apagado");
    expect(base.estadoBase.trabajos).toBe(0);
    expect(await apagar(base.conexion)).toBe("ya estaba apagado");
  });

  it("sin pg_cron instalado no falla", async () => {
    expect(await apagar(baseFalsa({ cron: false }).conexion)).toContain("ya estaba apagado");
  });
});

describe("encender", () => {
  it("reaplica la migración y muestra el estado", async () => {
    const base = baseFalsa({ trabajos: 0 });
    const s = await encender(base.conexion);
    expect(base.archivos).toEqual([MIGRACION_CRON]);
    expect(s.startsWith("encendido")).toBe(true);
    expect(s).toContain("ACTIVO");
  });

  it("apagar → 0 trabajos, encender → 1, encender otra vez → sigue 1", async () => {
    const base = baseFalsa({ trabajos: 1 });
    expect(await apagar(base.conexion)).toBe("apagado");
    expect(base.estadoBase.trabajos).toBe(0);
    expect(await encender(base.conexion)).toContain("ACTIVO (* * * * *)");
    expect(base.estadoBase.trabajos).toBe(1);
    const otra = await encender(base.conexion);
    expect(base.estadoBase.trabajos).toBe(1);
    expect(otra).not.toContain("ATENCIÓN");
    expect(base.archivos).toEqual([MIGRACION_CRON, MIGRACION_CRON]);
  });
});

describe("migración (lectura estática; la idempotencia real se prueba en la base)", () => {
  const sql = readFileSync(MIGRACION_CRON, "utf8");
  const sinComentarios = sql.replace(/--.*$/gm, "");
  // Lo que corre fuera de bloques $$…$$ / $cmd$…$cmd$ en cada pasada.
  const nivelSuperior = sinComentarios.replace(/\$(\w*)\$[\s\S]*?\$\1\$/g, "<bloque>");

  it("no ejecuta create extension ni grant fuera de un bloque condicional", () => {
    expect(nivelSuperior).not.toMatch(/create\s+extension/i);
    expect(nivelSuperior).not.toMatch(/\bgrant\b/i);
  });

  it("cada create extension va detrás de su comprobación en pg_extension", () => {
    for (const ext of ["pg_cron", "pg_net"]) {
      const guardia = sinComentarios.indexOf(`if not exists (select 1 from pg_extension where extname = '${ext}')`);
      const crear = sinComentarios.indexOf(`execute 'create extension ${ext} `);
      expect(guardia).toBeGreaterThan(-1);
      expect(crear).toBeGreaterThan(guardia);
    }
    expect(sinComentarios).not.toMatch(/create extension if not exists/i);
  });

  it("programa el trabajo en un único sitio: la migración (encender la reaplica)", () => {
    expect(sinComentarios.match(/cron\.schedule\(/g)).toHaveLength(1);
    const modulo = readFileSync("src/operacion/esperas-interruptor.ts", "utf8");
    expect(modulo).not.toMatch(/cron\.schedule\(/);
    expect(sinComentarios).not.toMatch(/create_secret/);
  });

  it("la guardia del secreto corre antes de instalar nada", () => {
    expect(sinComentarios.indexOf("falta el secreto tareas_secret en Vault")).toBeLessThan(
      sinComentarios.indexOf("create extension"),
    );
  });
});

describe("secretos", () => {
  it("redactar borra la URL, la contraseña (cruda y decodificada) y TAREAS_SECRET", () => {
    const secretos = secretosDelEntorno({ SUPABASE_DB_URL: URL_DB, TAREAS_SECRET: SECRETO });
    const texto = `psql: fallo en ${URL_DB}; clave cl@ve-super-privada; cl%40ve-super-privada; Bearer ${SECRETO}`;
    const limpio = redactar(texto, secretos);
    expect(limpio).not.toContain(SECRETO);
    expect(limpio).not.toContain("cl@ve-super-privada");
    expect(limpio).not.toContain("cl%40ve-super-privada");
    expect(limpio).not.toContain("pooler.supabase.com:5432/postgres?");
  });

  it("si la base devolviera el secreto, la salida del script lo oculta", async () => {
    const { conexion } = baseFalsa({ trabajos: 1, respuestas: [r(200)], ruido: `Bearer ${SECRETO}` });
    const secretos = secretosDelEntorno({ TAREAS_SECRET: SECRETO });
    const salida = redactar(await estado(conexion), secretos);
    expect(salida).not.toContain(SECRETO);
    expect(salida).toContain("[oculto]");
  });

  it("claveDeUrl saca la contraseña aunque traiga caracteres que rompen new URL", () => {
    expect(claveDeUrl("postgresql://postgres.ref:ab#c?d/e@host.example:5432/postgres")).toBe("ab#c?d/e");
    expect(claveDeUrl("postgresql://postgres.ref@host.example:5432/postgres")).toBeUndefined();
    const secretos = secretosDelEntorno({ SUPABASE_DB_URL: "postgresql://u:ab#c?d/e@h:5432/postgres" });
    expect(redactar("error con ab#c?d/e", secretos)).toBe("error con [oculto]");
  });

  it("conexionPsql rechaza una cadena que no es postgres:// sin mostrarla", () => {
    expect(() => conexionPsql("https://ejemplo.invalid/x", [])).toThrow(/no se muestra su valor/);
  });
});
