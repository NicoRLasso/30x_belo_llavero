import { describe, expect, it, vi } from "vitest";

// `server-only` lo resuelve el compilador de Next; en Vitest no existe.
vi.mock("server-only", () => ({}));

import type { ClienteSesion } from "@/auth/servidor";
import { ErrorLecturaPanel, leerPanel } from "./panel";

const DUENO = "a0000000-0000-4000-8000-00000000000a";
const AHORA = new Date("2026-11-28T12:00:00Z");

type Resultado = { data: unknown; error: { code: string } | null };

/** Cliente falso: toda consulta encadenable devuelve el resultado de su tabla. */
function clienteFalso(tablas: Record<string, Resultado>): ClienteSesion {
  const consulta = (r: Resultado): unknown => {
    const q: Record<string, unknown> = {};
    for (const m of ["select", "eq", "gte", "order", "limit"]) q[m] = () => q;
    q.maybeSingle = async () => r;
    q.then = (ok: (v: Resultado) => unknown) => Promise.resolve(r).then(ok);
    return q;
  };
  return { from: (t: string) => consulta(tablas[t] ?? { data: [], error: null }) } as unknown as ClienteSesion;
}

const base = (expira: string | null): Record<string, Resultado> => ({
  espacios: { data: expira ? { expira_en: expira } : null, error: null },
  duenos: { data: { nombre: "Camilo Ríos", ciudad: "Houston", pais: "EE. UU." }, error: null },
  belo_saldos: { data: { monto_micro: 1_121_480_000 }, error: null },
  belo_depositos: { data: { metodo: "ACH", monto_micro: 1_250_000_000, creado_en: "2026-11-03T15:00:00Z" }, error: null },
  llaves: {
    data: [
      { id: "l1", nombre: "Gloria", relacion: "mamá", ciudad: "Pereira", estado: "invitada", periodo: "mensual", cupo_cop: 800000, nota_estado: null },
    ],
    error: null,
  },
  movimientos: {
    data: [
      { llave_id: "l1", monto_cop: 372000, costo_conversion_cop: 3720, creado_en: "2026-11-10T15:00:00Z" },
      { llave_id: "l1", monto_cop: 90000, costo_conversion_cop: 900, creado_en: "2026-10-20T15:00:00Z" },
    ],
    error: null,
  },
});

describe("leerPanel", () => {
  it("devuelve null si el espacio no existe", async () => {
    expect(await leerPanel(clienteFalso(base(null)), DUENO, AHORA)).toBeNull();
  });

  it("devuelve null si el espacio ya venció aunque su fila siga en la base", async () => {
    expect(await leerPanel(clienteFalso(base("2026-11-28T11:59:59Z")), DUENO, AHORA)).toBeNull();
    expect(await leerPanel(clienteFalso(base("2026-11-28T12:00:00Z")), DUENO, AHORA)).toBeNull();
  });

  it("lee saldo, llaves y gasto del periodo de un espacio vigente", async () => {
    const d = await leerPanel(clienteFalso(base("2026-12-01T07:00:00Z")), DUENO, AHORA);
    expect(d?.saldoMicro).toBe(1_121_480_000);
    expect(d?.llaves[0]?.gastadoCop).toBe(372000);
    expect(d?.venceEn).toBe("2026-12-01T07:00:00Z");
  });

  it("devuelve por llave solo los movimientos del periodo, con monto y costo de conversión", async () => {
    const d = await leerPanel(clienteFalso(base("2026-12-01T07:00:00Z")), DUENO, AHORA);
    expect(d?.llaves[0]?.movimientosPeriodo).toEqual([{ montoCop: 372000, costoConversionCop: 3720 }]);
  });

  it("falla sin datos del visitante si una consulta es rechazada", async () => {
    const t = base("2026-12-01T07:00:00Z");
    t.llaves = { data: null, error: { code: "42501" } };
    await expect(leerPanel(clienteFalso(t), DUENO, AHORA)).rejects.toThrow(ErrorLecturaPanel);
  });
});
