import { MAX_MONTO_TRANSACCION_COP } from "@/dominio/reglas";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorBelo, type BeloGateway } from "./gateway";
import { crearAlmacenMemoria } from "./memoria";
import { crearBeloSimulado, vigenciaCotizacionMs } from "./simulado";
import { fuenteTasaFija } from "./tasa-fija";

// Los casos de 40 s fijan el modo apagado: no dependen del entorno de quien corre los tests.
beforeEach(() => {
  vi.stubEnv("VERIFICACION_SIMULADA", "");
});
afterEach(() => {
  vi.unstubAllEnvs();
});

const DUENO = "dueno-1";
const LLAVE = "llave-1";

function montar(saldo = 20_000_000, otroSaldo = 0) {
  let t = Date.UTC(2026, 10, 28, 12, 0, 0);
  let n = 0;
  const almacen = crearAlmacenMemoria({
    saldos: { [DUENO]: saldo, "dueno-2": otroSaldo },
    depositos: {
      [DUENO]: [
        {
          id: "d1",
          metodo: "ACH",
          montoMicro: saldo,
          descripcion: "Depósito ACH",
          creadoEn: "2026-11-27T00:00:00.000Z",
        },
      ],
    },
  });
  const belo: BeloGateway = crearBeloSimulado({
    almacen,
    fuenteTasa: fuenteTasaFija,
    spread: 0.01,
    ahora: () => new Date(t),
    generarId: () => `id-${++n}`,
  });
  return { belo, avanzar: (ms: number) => (t += ms) };
}

const cotizar = (belo: BeloGateway, montoCop = 35_000) =>
  belo.swaps.cotizar({ duenoId: DUENO, llaveId: LLAVE, montoCop });

const ejec = (belo: BeloGateway, swapId: string, clave: string, qr: string | null = null) =>
  belo.pagos.ejecutar({
    duenoId: DUENO,
    llaveId: LLAVE,
    intentoId: "int-1",
    swapId,
    comercioLlave: "@comercio",
    qrTrxid: qr,
    claveIdempotencia: clave,
  });

const codigo = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e instanceof ErrorBelo ? e.codigo : "otro";
  }
  return "ok";
};

const saldoDe = async (belo: BeloGateway) => (await belo.saldos.obtener(DUENO))[0]?.montoMicro;

describe("flujo feliz", () => {
  it("cotiza, paga y descuenta", async () => {
    const { belo } = montar();
    const swap = await cotizar(belo);
    expect(swap.usdcMicro).toBe(9_736_882);
    expect(swap.tasaAplicada).toBe(3594.58);
    expect(new Date(swap.venceEn).getTime() - new Date(swap.creadoEn).getTime()).toBe(40_000);
    const r = await ejec(belo, swap.id, "k1");
    expect(r.repetido).toBe(false);
    expect(r.costoConversionCop).toBe(354);
    expect(await saldoDe(belo)).toBe(20_000_000 - 9_736_882);
    expect(await belo.depositos.listar(DUENO)).toHaveLength(1);
  });
});

describe("vigencia con la verificación simulada encendida (S-167, 28-nov)", () => {
  it("apagado o con otro valor: 40 s; solo '1' la sube a 180 s, leída en cada llamada", () => {
    expect(vigenciaCotizacionMs()).toBe(40_000);
    for (const v of ["0", "true", "yes", " 1"]) {
      vi.stubEnv("VERIFICACION_SIMULADA", v);
      expect(vigenciaCotizacionMs(), v).toBe(40_000);
    }
    vi.stubEnv("VERIFICACION_SIMULADA", "1");
    expect(vigenciaCotizacionMs()).toBe(180_000);
    vi.stubEnv("VERIFICACION_SIMULADA", "");
    expect(vigenciaCotizacionMs()).toBe(40_000);
  });

  it("encendida: venceEn = creadoEn + 180 s", async () => {
    vi.stubEnv("VERIFICACION_SIMULADA", "1");
    const { belo } = montar();
    const swap = await cotizar(belo);
    expect(new Date(swap.venceEn).getTime() - new Date(swap.creadoEn).getTime()).toBe(180_000);
  });

  it("encendida: vence a los 180.001 ms pero no a los 180.000 (ni a los 40.001)", async () => {
    vi.stubEnv("VERIFICACION_SIMULADA", "1");
    const a = montar();
    const s1 = await cotizar(a.belo);
    a.avanzar(180_000);
    expect(await codigo(ejec(a.belo, s1.id, "k1"))).toBe("ok");
    const b = montar();
    const s2 = await cotizar(b.belo);
    b.avanzar(180_001);
    expect(await codigo(ejec(b.belo, s2.id, "k1"))).toBe("COTIZACION_VENCIDA");
    const c = montar();
    const s3 = await cotizar(c.belo);
    c.avanzar(40_001);
    expect(await codigo(ejec(c.belo, s3.id, "k1"))).toBe("ok");
  });

  it("la vigencia se fija al cotizar: apagar el interruptor después no acorta una cotización ya emitida", async () => {
    vi.stubEnv("VERIFICACION_SIMULADA", "1");
    const a = montar();
    const s = await cotizar(a.belo);
    vi.stubEnv("VERIFICACION_SIMULADA", "");
    a.avanzar(120_000);
    expect(await codigo(ejec(a.belo, s.id, "k1"))).toBe("ok");
  });
});

describe("errores", () => {
  it("vence a los 40.001 ms pero no a los 40.000", async () => {
    const a = montar();
    const s1 = await cotizar(a.belo);
    a.avanzar(40_000);
    expect(await codigo(ejec(a.belo, s1.id, "k1"))).toBe("ok");
    const b = montar();
    const s2 = await cotizar(b.belo);
    b.avanzar(40_001);
    expect(await codigo(ejec(b.belo, s2.id, "k1"))).toBe("COTIZACION_VENCIDA");
  });
  it("cotización usada", async () => {
    const { belo } = montar();
    const s = await cotizar(belo);
    await ejec(belo, s.id, "k1");
    expect(await codigo(ejec(belo, s.id, "k2"))).toBe("COTIZACION_USADA");
  });
  it("cotización inexistente o de otro dueño", async () => {
    const { belo } = montar();
    expect(await codigo(ejec(belo, "nada", "k1"))).toBe("COTIZACION_INEXISTENTE");
    const s = await cotizar(belo);
    const ajeno = belo.pagos.ejecutar({
      duenoId: "otro",
      llaveId: LLAVE,
      intentoId: "i",
      swapId: s.id,
      comercioLlave: "@c",
      qrTrxid: null,
      claveIdempotencia: "k9",
    });
    expect(await codigo(ajeno)).toBe("COTIZACION_INEXISTENTE");
  });
  it("saldo insuficiente al cotizar", async () => {
    const { belo } = montar(1_000_000);
    expect(await codigo(cotizar(belo))).toBe("SALDO_INSUFICIENTE");
  });
  it("saldo insuficiente al ejecutar (dos cotizaciones, saldo para una)", async () => {
    const { belo } = montar(12_000_000);
    const s1 = await cotizar(belo);
    const s2 = await cotizar(belo);
    await ejec(belo, s1.id, "k1");
    expect(await codigo(ejec(belo, s2.id, "k2"))).toBe("SALDO_INSUFICIENTE");
  });
  it("monto inválido", async () => {
    const { belo } = montar();
    for (const m of [0, -5, 10.5, Number.NaN]) {
      expect(await codigo(cotizar(belo, m))).toBe("MONTO_INVALIDO");
    }
  });
  it("QR ya pagado con otra clave y otra cotización", async () => {
    const { belo } = montar();
    const s1 = await cotizar(belo);
    await ejec(belo, s1.id, "k1", "TRX-1");
    const s2 = await cotizar(belo);
    expect(await codigo(ejec(belo, s2.id, "k2", "TRX-1"))).toBe("QR_YA_PAGADO");
    expect(await codigo(ejec(belo, s2.id, "k3", "TRX-2"))).toBe("ok");
  });
});

describe("idempotencia", () => {
  it("misma clave: un solo descuento y repetido true", async () => {
    const { belo } = montar();
    const s = await cotizar(belo);
    const a = await ejec(belo, s.id, "k1");
    const b = await ejec(belo, s.id, "k1");
    expect(b.repetido).toBe(true);
    expect(b.pago.id).toBe(a.pago.id);
    expect(await saldoDe(belo)).toBe(20_000_000 - 9_736_882);
  });
  it("20 ejecuciones concurrentes con la misma clave: un solo descuento", async () => {
    const { belo } = montar();
    const s = await cotizar(belo);
    const rs = await Promise.all(Array.from({ length: 20 }, () => ejec(belo, s.id, "k1")));
    expect(rs.filter((r) => !r.repetido)).toHaveLength(1);
    expect(new Set(rs.map((r) => r.pago.id)).size).toBe(1);
    expect(await saldoDe(belo)).toBe(20_000_000 - 9_736_882);
  });
});

describe("idempotencia por dueño y huella", () => {
  it("dos dueños con la misma clave: cada uno paga lo suyo sin fuga", async () => {
    const { belo } = montar(20_000_000, 30_000_000);
    const s1 = await cotizar(belo);
    const s2 = await belo.swaps.cotizar({ duenoId: "dueno-2", llaveId: "llave-2", montoCop: 50_000 });
    const r1 = await ejec(belo, s1.id, "misma");
    const r2 = await belo.pagos.ejecutar({
      duenoId: "dueno-2", llaveId: "llave-2", intentoId: "i2", swapId: s2.id,
      comercioLlave: "@otro", qrTrxid: null, claveIdempotencia: "misma",
    });
    expect(r2.repetido).toBe(false);
    expect(r2.pago.id).not.toBe(r1.pago.id);
    expect(r2.pago.comercioLlave).toBe("@otro");
    expect(r2.usdcMicro).toBe(s2.usdcMicro);
    expect((await belo.saldos.obtener("dueno-2"))[0]?.montoMicro).toBe(30_000_000 - s2.usdcMicro);
    expect(await saldoDe(belo)).toBe(20_000_000 - s1.usdcMicro);
  });
  it("misma clave y dueño con otro swap o comercio: CLAVE_REUTILIZADA sin descontar", async () => {
    const { belo } = montar();
    const s1 = await cotizar(belo);
    const s2 = await cotizar(belo);
    await ejec(belo, s1.id, "k1");
    const tras1 = await saldoDe(belo);
    expect(await codigo(ejec(belo, s2.id, "k1"))).toBe("CLAVE_REUTILIZADA");
    const otroComercio = belo.pagos.ejecutar({
      duenoId: DUENO, llaveId: LLAVE, intentoId: "int-1", swapId: s1.id,
      comercioLlave: "@distinto", qrTrxid: null, claveIdempotencia: "k1",
    });
    expect(await codigo(otroComercio)).toBe("CLAVE_REUTILIZADA");
    expect(await saldoDe(belo)).toBe(tras1);
    // el swap s2 sigue sin usar y paga con otra clave
    expect(await codigo(ejec(belo, s2.id, "k2"))).toBe("ok");
  });
  it("un dueño ajeno no recibe el resultado previo aunque conozca swap y clave", async () => {
    const { belo } = montar();
    const s = await cotizar(belo);
    await ejec(belo, s.id, "k1");
    const ajeno = belo.pagos.ejecutar({
      duenoId: "dueno-2", llaveId: LLAVE, intentoId: "i", swapId: s.id,
      comercioLlave: "@comercio", qrTrxid: null, claveIdempotencia: "k1",
    });
    expect(await codigo(ajeno)).toBe("COTIZACION_INEXISTENTE");
  });
  it("doble toque: un solo descuento, repetido true", async () => {
    const { belo } = montar();
    const s = await cotizar(belo);
    const [a, b] = await Promise.all([ejec(belo, s.id, "k1", "TRX-9"), ejec(belo, s.id, "k1", "TRX-9")]);
    expect([a.repetido, b.repetido].sort()).toEqual([false, true]);
    expect(await saldoDe(belo)).toBe(20_000_000 - s.usdcMicro);
  });
  it("tope de monto: MONTO_INVALIDO sin dejar swap; cuadre de saldos", async () => {
    const { belo } = montar(20_000_000);
    expect(await codigo(cotizar(belo, MAX_MONTO_TRANSACCION_COP + 1))).toBe("MONTO_INVALIDO");
    expect(await saldoDe(belo)).toBe(20_000_000);
    const s = await cotizar(belo);
    await ejec(belo, s.id, "k1");
    await ejec(belo, s.id, "k1");
    expect(await saldoDe(belo)).toBe(20_000_000 - 9_736_882);
  });
});
