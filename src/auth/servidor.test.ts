import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ getAll: () => [], set: () => {} }) }));

import { entornoSesion, exigirDueno, NoAutorizado, type ClienteSesion } from "./servidor";

const FUTURO = new Date(Date.now() + 3600_000).toISOString();
const UID = "d0000000-0000-4000-8000-00000000000d";

type Reclamos = { data: { claims: { sub?: unknown } } | null; error: Error | null };
type Fila = { data: { dueno_id: string; expira_en: string } | null; error: { code: string } | null };

function cliente(reclamos: Reclamos, fila: Fila) {
  const filtros: unknown[] = [];
  const c = {
    auth: { getClaims: async () => reclamos },
    from: (tabla: string) => ({
      select: () => ({
        eq: (col: string, val: string) => {
          filtros.push({ tabla, col, val });
          return { maybeSingle: async () => fila };
        },
      }),
    }),
  };
  return { crear: async () => c as unknown as ClienteSesion, filtros };
}

describe("exigirDueno", () => {
  it("devuelve el sub del JWT si tiene fila en espacios, filtrando por ese sub", async () => {
    const { crear, filtros } = cliente(
      { data: { claims: { sub: UID } }, error: null },
      { data: { dueno_id: UID, expira_en: FUTURO }, error: null },
    );
    expect(await exigirDueno(crear)).toEqual({ duenoId: UID });
    expect(filtros).toEqual([{ tabla: "espacios", col: "dueno_id", val: UID }]);
  });

  it("espacio vencido (expira_en pasada) → NoAutorizado", async () => {
    const { crear } = cliente(
      { data: { claims: { sub: UID } }, error: null },
      { data: { dueno_id: UID, expira_en: new Date(Date.now() - 1000).toISOString() }, error: null },
    );
    await expect(exigirDueno(crear)).rejects.toBeInstanceOf(NoAutorizado);
  });

  it("sin sesión → NoAutorizado", async () => {
    const { crear } = cliente({ data: null, error: null }, { data: null, error: null });
    await expect(exigirDueno(crear)).rejects.toBeInstanceOf(NoAutorizado);
  });

  it("JWT inválido → NoAutorizado", async () => {
    const { crear } = cliente({ data: null, error: new Error("invalid JWT") }, { data: null, error: null });
    await expect(exigirDueno(crear)).rejects.toBeInstanceOf(NoAutorizado);
  });

  it("sub que no es uuid → NoAutorizado sin consultar la base", async () => {
    const { crear, filtros } = cliente(
      { data: { claims: { sub: "anon" } }, error: null },
      { data: { dueno_id: "anon", expira_en: FUTURO }, error: null },
    );
    await expect(exigirDueno(crear)).rejects.toBeInstanceOf(NoAutorizado);
    expect(filtros).toEqual([]);
  });

  it("sesión válida sin fila en espacios → NoAutorizado", async () => {
    const { crear } = cliente({ data: { claims: { sub: UID } }, error: null }, { data: null, error: null });
    await expect(exigirDueno(crear)).rejects.toBeInstanceOf(NoAutorizado);
  });

  it("error al leer espacios → NoAutorizado", async () => {
    const { crear } = cliente({ data: { claims: { sub: UID } }, error: null }, { data: null, error: { code: "42501" } });
    await expect(exigirDueno(crear)).rejects.toBeInstanceOf(NoAutorizado);
  });
});

describe("entornoSesion", () => {
  it("nombra la variable que falta, sin valores", () => {
    expect(() => entornoSesion({ NEXT_PUBLIC_SUPABASE_URL: "https://p.supabase.co" })).toThrow(
      /NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY/,
    );
  });
});
