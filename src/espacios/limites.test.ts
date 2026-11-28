import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { crearEspacio, DURACION_ESPACIO_MS, type DepsCreacion } from "./crear";
import {
  CONFIG_POR_DEFECTO,
  claveDeRed,
  comprobarLimites,
  crearAntesDeCrear,
  ErrorLimite,
  hashIp,
  HORA_MS,
  LIMITE_POR_DIA,
  inicioDiaColombia,
  leerSal,
  obtenerIp,
  ventanas,
  type AlmacenLimites,
  type ConfigLimites,
} from "./limites";
import { limpiarVencidos, MAX_LIMPIEZA, type AlmacenLimpieza } from "./limpieza";

const SAL = "sal-de-prueba-0123456789";
const T0 = new Date("2026-11-28T15:00:00.000Z"); // 10:00 en Colombia
const IP_A = "203.0.113.10";
const IP_B = "203.0.113.11";

type Fila = { dueno_id: string; ip_hash: string | null; creado_en: Date; expira_en: Date };

/** Base en memoria que imita `espacios` y la función SQL `espacios_crear_limitado` (atómica). */
function crearBase(reloj: { ahora: Date }, config: ConfigLimites) {
  const filas: Fila[] = [];
  const almacen: AlmacenLimites = {
    async contarPorIp(ipHash, desde) {
      await Promise.resolve();
      return filas.filter((f) => f.ip_hash === ipHash && f.creado_en >= desde).length;
    },
    async contarDesde(desde) {
      await Promise.resolve();
      return filas.filter((f) => f.creado_en >= desde).length;
    },
  };
  /** Sección sin `await` entre contar e insertar = lo que garantiza el candado de la función SQL. */
  async function insertarAtomico(fila: { dueno_id: string; expira_en: string; ip_hash: string | null }): Promise<void> {
    await Promise.resolve();
    const { desdeHora, desdeDia } = ventanas(reloj.ahora);
    if (fila.ip_hash && filas.filter((f) => f.ip_hash === fila.ip_hash && f.creado_en >= desdeHora).length >= config.porIpHora)
      throw new ErrorLimite("LIMITE_IP");
    if (filas.filter((f) => f.creado_en >= desdeDia).length >= config.porDia) throw new ErrorLimite("LIMITE_DIA");
    filas.push({ dueno_id: fila.dueno_id, ip_hash: fila.ip_hash, creado_en: reloj.ahora, expira_en: new Date(fila.expira_en) });
  }
  /** Lo que haría un insert sin candado ni recuento: la carrera que se evita. */
  async function insertarIngenuo(fila: { dueno_id: string; expira_en: string; ip_hash: string | null }): Promise<void> {
    await Promise.resolve();
    filas.push({ dueno_id: fila.dueno_id, ip_hash: fila.ip_hash, creado_en: reloj.ahora, expira_en: new Date(fila.expira_en) });
  }
  return { filas, almacen, insertarAtomico, insertarIngenuo };
}

function montar(opciones: { config?: ConfigLimites; sal?: () => string; ingenuo?: boolean } = {}) {
  const config = opciones.config ?? { porIpHora: 20, porDia: LIMITE_POR_DIA };
  const reloj = { ahora: T0 };
  const base = crearBase(reloj, config);
  const logs: string[] = [];
  const borrados: string[] = [];
  const limpieza: AlmacenLimpieza = { vencidos: async () => [], esAnonimo: async () => true, borrarUsuario: async () => {} };
  let n = 0;
  const antes = crearAntesDeCrear({
    almacen: () => base.almacen,
    almacenLimpieza: () => limpieza,
    sal: opciones.sal ?? (() => SAL),
    ahora: () => reloj.ahora,
    config,
    log: (m) => logs.push(m),
  });
  const deps: DepsCreacion = {
    antesDeCrear: antes,
    iniciarAnonimo: async () => {
      n += 1;
      return `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
    },
    insertarEspacio: opciones.ingenuo ? base.insertarIngenuo : base.insertarAtomico,
    sembrar: async () => {},
    borrarUsuario: async (id) => {
      borrados.push(id);
    },
    ahora: () => reloj.ahora,
    log: (m) => logs.push(m),
  };
  const crear = (ip: string, extra: Record<string, string> = {}) =>
    crearEspacio({ headers: new Headers({ "x-real-ip": ip, ...extra }) }, deps);
  return { reloj, base, logs, borrados, crear, deps, antes };
}

describe("obtenerIp y hashIp", () => {
  it("usa x-real-ip y, si falta, el último valor de x-forwarded-for", () => {
    expect(obtenerIp(new Headers({ "x-real-ip": IP_A }))).toBe(IP_A);
    expect(obtenerIp(new Headers({ "x-forwarded-for": `1.1.1.1, ${IP_A}` }))).toBe(IP_A);
  });

  it("valores falsificados por el cliente no cambian el cubo", () => {
    const base = obtenerIp(new Headers({ "x-real-ip": IP_A, "x-forwarded-for": IP_A }));
    // El cliente antepone IPs en x-forwarded-for y manda cabeceras que no son de plataforma.
    const falsa = new Headers({
      "x-real-ip": IP_A,
      "x-forwarded-for": `9.9.9.9, 8.8.8.8, ${IP_A}`,
      "x-vercel-forwarded-for": "7.7.7.7",
      forwarded: "for=6.6.6.6",
      "cf-connecting-ip": "5.5.5.5",
    });
    expect(obtenerIp(falsa)).toBe(base);
    expect(obtenerIp(new Headers({ "x-forwarded-for": `9.9.9.9, 8.8.8.8, ${IP_A}` }))).toBe(IP_A);
  });

  it("sin IP válida cae en un cubo común (no en una IP elegida por el cliente)", () => {
    expect(obtenerIp(new Headers())).toBe("sin-ip");
    expect(obtenerIp(new Headers({ "x-real-ip": "no-es-ip", "x-forwarded-for": "tampoco" }))).toBe("sin-ip");
  });

  it("el hash de la misma IP es estable, distinto para otra IP o sal, y no contiene la IP", () => {
    const h = hashIp(IP_A, SAL);
    expect(hashIp(IP_A, SAL)).toBe(h);
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(hashIp(IP_B, SAL)).not.toBe(h);
    expect(hashIp(IP_A, `${SAL}-otra`)).not.toBe(h);
    expect(h).not.toContain(IP_A);
    expect(h).not.toContain(SAL);
  });

  it("sin IP_HASH_SALT falla con un error claro que no muestra valores", () => {
    expect(() => leerSal({})).toThrow(/IP_HASH_SALT/);
    expect(() => leerSal({ IP_HASH_SALT: "   " })).toThrow(/IP_HASH_SALT/);
    expect(leerSal({ IP_HASH_SALT: "abc" })).toBe("abc");
  });
});

describe("claveDeRed (S-138)", () => {
  it("IPv6 del mismo /64 comparten clave; otro /64 no", () => {
    expect(claveDeRed("2001:db8:1:2:aaaa::1")).toBe(claveDeRed("2001:db8:1:2:bbbb::9"));
    expect(claveDeRed("2001:db8:1:2:aaaa::1")).toBe("2001:db8:1:2::/64");
    expect(claveDeRed("2001:db8:1:3::1")).not.toBe(claveDeRed("2001:db8:1:2::1"));
  });
  it("IPv4 igual; IPv4 mapeada en IPv6 -> la IPv4 (decimal y hexadecimal)", () => {
    expect(claveDeRed("203.0.113.7")).toBe("203.0.113.7");
    expect(claveDeRed("::ffff:203.0.113.7")).toBe("203.0.113.7");
    expect(claveDeRed("::FFFF:cb00:7107")).toBe("203.0.113.7");
  });
  it("forma comprimida, expandida y en mayúsculas dan la misma clave", () => {
    const k = claveDeRed("2001:db8::1");
    expect(k).toBe("2001:db8:0:0::/64");
    expect(claveDeRed("2001:0db8:0000:0000:0000:0000:0000:0001")).toBe(k);
    expect(claveDeRed("2001:DB8::ABCD")).toBe(k);
    expect(claveDeRed("fe80::1%eth0")).toBe("fe80:0:0:0::/64");
  });
  it("entradas malformadas o sin-ip caen en sin-ip", () => {
    for (const x of ["sin-ip", "", "basura", "1:2:3:4:5:6:7:8:9", "2001:db8::1::2", "999.1.1.1"]) expect(claveDeRed(x)).toBe("sin-ip");
  });
  it("hashIp usa la clave de red: mismo /64 mismo hash, y no contiene la IP", () => {
    expect(hashIp("2001:db8:1:2::1", SAL)).toBe(hashIp("2001:db8:1:2:ffff::2", SAL));
    expect(hashIp("2001:db8:1:2::1", SAL)).not.toBe(hashIp("2001:db8:1:3::1", SAL));
    expect(hashIp("::ffff:203.0.113.7", SAL)).toBe(hashIp("203.0.113.7", SAL));
    expect(hashIp("2001:db8:1:2::1", SAL)).not.toContain("2001");
  });
  it("21 creaciones desde 21 IPv6 distintas del mismo /64: la 21 da LIMITE_IP", async () => {
    const m = montar();
    for (let i = 0; i < 20; i++) expect(await m.crear(`2001:db8:1:2::${(i + 1).toString(16)}`)).toMatchObject({ ok: true });
    expect(await m.crear("2001:db8:1:2:ffff::99")).toEqual({ ok: false, motivo: "LIMITE_IP", estadoHttp: 429 });
    expect(await m.crear("2001:db8:1:3::1")).toMatchObject({ ok: true });
    expect(JSON.stringify(m.base.filas)).not.toContain("2001:db8");
  });
  it("cabecera IPv6 malformada cae en el cubo sin-ip", () => {
    expect(claveDeRed(obtenerIp(new Headers({ "x-real-ip": "2001:db8::zz" })))).toBe("sin-ip");
  });
});

describe("día de Colombia", () => {
  it("las 00:00 de Colombia son las 05:00 UTC", () => {
    expect(inicioDiaColombia(new Date("2026-11-28T15:00:00Z")).toISOString()).toBe("2026-11-28T05:00:00.000Z");
    expect(inicioDiaColombia(new Date("2026-11-28T05:00:00Z")).toISOString()).toBe("2026-11-28T05:00:00.000Z");
    expect(inicioDiaColombia(new Date("2026-11-28T04:59:59Z")).toISOString()).toBe("2026-11-27T05:00:00.000Z");
    expect(inicioDiaColombia(new Date("2026-11-29T02:00:00Z")).toISOString()).toBe("2026-11-28T05:00:00.000Z");
  });
});

describe("comprobarLimites", () => {
  it("20 por IP en una hora: la 21 da LIMITE_IP; otra IP pasa; tras la hora vuelve a permitir", async () => {
    const m = montar();
    for (let i = 0; i < 20; i++) expect(await m.crear(IP_A)).toMatchObject({ ok: true });
    expect(m.base.filas).toHaveLength(20);

    const rechazo = await m.crear(IP_A);
    expect(rechazo).toEqual({ ok: false, motivo: "LIMITE_IP", estadoHttp: 429 });
    expect(m.base.filas).toHaveLength(20); // ni fila
    expect(m.borrados).toEqual([]); // ni usuario (ni se creó)

    expect(await m.crear(IP_B)).toMatchObject({ ok: true });

    m.reloj.ahora = new Date(T0.getTime() + HORA_MS + 1);
    expect(await m.crear(IP_A)).toMatchObject({ ok: true });
  });

  it("tope diario lleno hoy: LIMITE_DIA; a las 00:00 de Colombia se reinicia el conteo", async () => {
    // Tope pequeño a propósito: esta prueba es del reinicio a medianoche, no del número 1.000.
    const m = montar({ config: { porIpHora: 1000, porDia: 3 } });
    for (let i = 0; i < 3; i++) {
      m.base.filas.push({ dueno_id: `u${i}`, ip_hash: `h${i}`, creado_en: new Date("2026-11-28T06:00:00Z"), expira_en: T0 });
    }
    expect(await m.crear(IP_A)).toEqual({ ok: false, motivo: "LIMITE_DIA", estadoHttp: 429 });
    // Justo antes de medianoche en Colombia (04:59:59Z del 29) sigue lleno.
    m.reloj.ahora = new Date("2026-11-29T04:59:59Z");
    expect(await m.crear(IP_A)).toMatchObject({ ok: false, motivo: "LIMITE_DIA" });
    // 00:00 en Colombia: 05:00Z del 29.
    m.reloj.ahora = new Date("2026-11-29T05:00:00Z");
    expect(await m.crear(IP_A)).toMatchObject({ ok: true });
  });

  it("el recuento por IP usa el hash: filas de otra IP no cuentan", async () => {
    const m = montar();
    const hA = hashIp(IP_A, SAL);
    for (let i = 0; i < 19; i++) m.base.filas.push({ dueno_id: `u${i}`, ip_hash: hA, creado_en: T0, expira_en: T0 });
    for (let i = 0; i < 50; i++) m.base.filas.push({ dueno_id: `v${i}`, ip_hash: hashIp(IP_B, SAL), creado_en: T0, expira_en: T0 });
    expect(await comprobarLimites({ ipHash: hA, ahora: T0, almacen: m.base.almacen })).toBeNull();
    m.base.filas.push({ dueno_id: "x", ip_hash: hA, creado_en: T0, expira_en: T0 });
    expect(await comprobarLimites({ ipHash: hA, ahora: T0, almacen: m.base.almacen })).toBe("LIMITE_IP");
  });

  it("cabeceras de IP falsificadas por el cliente no permiten saltarse el límite", async () => {
    const m = montar();
    for (let i = 0; i < 20; i++) {
      const r = await m.crear(IP_A, { "x-forwarded-for": `198.51.100.${i}, ${IP_A}`, "x-vercel-forwarded-for": `198.51.100.${i}` });
      expect(r).toMatchObject({ ok: true });
    }
    const r = await m.crear(IP_A, { "x-forwarded-for": "198.51.100.200, 198.51.100.201" });
    expect(r).toMatchObject({ ok: false, motivo: "LIMITE_IP" });
  });
});

describe("tope diario por defecto: frontera 1.000 con dobles de conteo (sin insertar 1.000 filas)", () => {
  function almacenCon(hoy: number): AlmacenLimites {
    return { contarPorIp: async () => 0, contarDesde: async () => hoy };
  }

  it("el tope por defecto es 1.000 espacios por día", () => {
    expect(LIMITE_POR_DIA).toBe(1000);
    expect(CONFIG_POR_DEFECTO.porDia).toBe(1000);
  });

  it("la creación 1.000 del día pasa (con 999 previos) y la 1.001 da LIMITE_DIA (con 1.000 previos)", async () => {
    const ipHash = hashIp(IP_A, SAL);
    expect(await comprobarLimites({ ipHash, ahora: T0, almacen: almacenCon(999) })).toBeNull();
    expect(await comprobarLimites({ ipHash, ahora: T0, almacen: almacenCon(1000) })).toBe("LIMITE_DIA");
  });
});

describe("carrera: 30 creaciones simultáneas desde la misma IP", () => {
  it("con el insert atómico nunca se supera el límite (margen 0): 20 pasan y 10 reciben 429 sin dejar usuario", async () => {
    const m = montar();
    const rs = await Promise.all(Array.from({ length: 30 }, () => m.crear(IP_A)));
    expect(rs.filter((r) => r.ok)).toHaveLength(20);
    expect(rs.filter((r) => !r.ok && r.motivo === "LIMITE_IP" && r.estadoHttp === 429)).toHaveLength(10);
    expect(m.base.filas).toHaveLength(20);
    expect(m.borrados).toHaveLength(10); // los usuarios anónimos que perdieron la carrera se borran
  });

  it("sin la comprobación atómica (solo contar antes) pasarían las 30: por eso existe la función SQL", async () => {
    const m = montar({ ingenuo: true });
    const rs = await Promise.all(Array.from({ length: 30 }, () => m.crear(IP_A)));
    expect(rs.filter((r) => r.ok)).toHaveLength(30);
  });

  it("tope diario también atómico bajo concurrencia (tope reducido solo en test)", async () => {
    const m = montar({ config: { porIpHora: 1000, porDia: 7 } });
    const rs = await Promise.all(Array.from({ length: 30 }, (_, i) => m.crear(`203.0.113.${100 + i}`)));
    expect(rs.filter((r) => r.ok)).toHaveLength(7);
    expect(rs.filter((r) => !r.ok && r.motivo === "LIMITE_DIA")).toHaveLength(23);
  });
});

describe("falla cerrado y registros", () => {
  it("sin IP_HASH_SALT no se crea nada y el error no muestra valores", async () => {
    const m = montar({
      sal: () => leerSal({}),
    });
    const r = await m.crear(IP_A);
    expect(r).toEqual({ ok: false, motivo: "ERROR_CONFIGURACION", estadoHttp: 500 });
    expect(m.base.filas).toHaveLength(0);
    expect(m.logs.join("\n")).toMatch(/IP_HASH_SALT/);
    expect(m.logs.join("\n")).not.toContain(IP_A);
  });

  it("si no se puede contar, se rechaza (503) y no se crea nada", async () => {
    const m = montar();
    const antes = crearAntesDeCrear({
      almacen: () => ({
        contarPorIp: async () => {
          throw new Error("postgres://secreto");
        },
        contarDesde: async () => 0,
      }),
      almacenLimpieza: () => ({ vencidos: async () => [], esAnonimo: async () => true, borrarUsuario: async () => {} }),
      sal: () => SAL,
      ahora: () => T0,
      config: { porIpHora: 20, porDia: LIMITE_POR_DIA },
      log: (x) => m.logs.push(x),
    });
    expect(await antes({ headers: new Headers({ "x-real-ip": IP_A }) })).toEqual({ ok: false, motivo: "ERROR_LIMITES", estadoHttp: 503 });
    expect(m.logs.join("\n")).not.toContain("secreto");
  });

  it("los registros no llevan la IP en claro ni el hash", async () => {
    const m = montar({ config: { porIpHora: 1, porDia: LIMITE_POR_DIA } });
    await m.crear(IP_A);
    await m.crear(IP_A);
    const hash = hashIp(IP_A, SAL);
    for (const l of m.logs) {
      expect(l).not.toContain(IP_A);
      expect(l).not.toContain(hash.slice(0, 12));
    }
    expect(m.base.filas[0]?.ip_hash).toBe(hash);
    expect(JSON.stringify(m.base.filas)).not.toContain(IP_A);
  });

  it("la fila guarda la caducidad a 72 h", async () => {
    const m = montar();
    await m.crear(IP_A);
    expect(m.base.filas[0]?.expira_en.getTime()).toBe(T0.getTime() + DURACION_ESPACIO_MS);
  });
});

describe("limpieza perezosa", () => {
  type U = { id: string; anonimo: boolean; expira: Date };
  function almacenDe(usuarios: U[], borrados: string[], ahoraRef: () => Date): AlmacenLimpieza {
    return {
      vencidos: async (ahora, max) =>
        usuarios
          .filter((u) => u.expira < ahora)
          .sort((a, b) => a.expira.getTime() - b.expira.getTime())
          .slice(0, max)
          .map((u) => u.id),
      esAnonimo: async (id) => usuarios.find((u) => u.id === id)?.anonimo === true,
      borrarUsuario: async (id) => {
        void ahoraRef;
        borrados.push(id);
      },
    };
  }
  const pasado = new Date(T0.getTime() - 1000);
  const futuro = new Date(T0.getTime() + HORA_MS);

  it("borra como máximo 20, solo vencidos", async () => {
    const usuarios: U[] = Array.from({ length: 35 }, (_, i) => ({ id: `v${i}`, anonimo: true, expira: new Date(pasado.getTime() - i) }));
    usuarios.push({ id: "vigente", anonimo: true, expira: futuro });
    const borrados: string[] = [];
    const r = await limpiarVencidos({ almacen: almacenDe(usuarios, borrados, () => T0), ahora: T0, log: () => {} });
    expect(MAX_LIMPIEZA).toBe(20);
    expect(r.borrados).toBe(20);
    expect(borrados).toHaveLength(20);
    expect(borrados).not.toContain("vigente");
  });

  it("un usuario no anónimo vencido NO se borra; uno anónimo vigente tampoco", async () => {
    const usuarios: U[] = [
      { id: "anonimo-vencido", anonimo: true, expira: pasado },
      { id: "humano-vencido", anonimo: false, expira: pasado },
      { id: "anonimo-vigente", anonimo: true, expira: futuro },
    ];
    const borrados: string[] = [];
    const r = await limpiarVencidos({ almacen: almacenDe(usuarios, borrados, () => T0), ahora: T0, log: () => {} });
    expect(borrados).toEqual(["anonimo-vencido"]);
    expect(r).toEqual({ borrados: 1, omitidos: 1, fallidos: 0 });
  });

  it("si no se puede saber si es anónimo, no se borra", async () => {
    const borrados: string[] = [];
    const r = await limpiarVencidos({
      almacen: {
        vencidos: async () => ["x"],
        esAnonimo: async () => {
          throw new Error("falla");
        },
        borrarUsuario: async (id) => {
          borrados.push(id);
        },
      },
      ahora: T0,
      log: () => {},
    });
    expect(borrados).toEqual([]);
    expect(r.fallidos).toBe(1);
  });

  it("se ejecuta al crear: el vencido se borra en la siguiente creación y el vigente no; un error de limpieza no impide crear", async () => {
    const m = montar();
    const usuarios: U[] = [
      { id: "viejo", anonimo: true, expira: pasado },
      { id: "vivo", anonimo: true, expira: futuro },
    ];
    const borrados: string[] = [];
    const antes = crearAntesDeCrear({
      almacen: () => m.base.almacen,
      almacenLimpieza: () => almacenDe(usuarios, borrados, () => T0),
      sal: () => SAL,
      ahora: () => T0,
      config: { porIpHora: 20, porDia: LIMITE_POR_DIA },
      log: (x) => m.logs.push(x),
    });
    expect(await antes({ headers: new Headers({ "x-real-ip": IP_A }) })).toMatchObject({ ok: true });
    expect(borrados).toEqual(["viejo"]);

    const rota = crearAntesDeCrear({
      almacen: () => m.base.almacen,
      almacenLimpieza: () => {
        throw new Error("sin credenciales");
      },
      sal: () => SAL,
      ahora: () => T0,
      config: { porIpHora: 20, porDia: LIMITE_POR_DIA },
      log: (x) => m.logs.push(x),
    });
    expect(await rota({ headers: new Headers({ "x-real-ip": IP_A }) })).toMatchObject({ ok: true });
  });

  it("un rechazo por límite no dispara la limpieza", async () => {
    const m = montar({ config: { porIpHora: 0, porDia: LIMITE_POR_DIA } });
    const borrados: string[] = [];
    const antes = crearAntesDeCrear({
      almacen: () => m.base.almacen,
      almacenLimpieza: () => almacenDe([{ id: "viejo", anonimo: true, expira: pasado }], borrados, () => T0),
      sal: () => SAL,
      ahora: () => T0,
      config: { porIpHora: 0, porDia: LIMITE_POR_DIA },
      log: () => {},
    });
    expect(await antes({ headers: new Headers({ "x-real-ip": IP_A }) })).toMatchObject({ ok: false, motivo: "LIMITE_IP" });
    expect(borrados).toEqual([]);
  });
});
