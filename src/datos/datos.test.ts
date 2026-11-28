import { describe, expect, it, vi } from "vitest";

// `server-only` lo resuelve el compilador de Next; en Vitest no existe.
vi.mock("server-only", () => ({}));

import { crearClienteAdmin, ErrorConfiguracionSupabase } from "./admin";
import { registrar, type DepsAuditoria } from "./auditoria";

const DUENO = "a0000000-0000-4000-8000-00000000000a";
const LLAVE = "b0000000-0000-4000-8000-00000000000b";

function depsFalsas(resultado: { error: { code: string } | null } | Error) {
  const insertados: unknown[] = [];
  const logs: string[] = [];
  const deps: DepsAuditoria = {
    cliente: () =>
      ({
        from: (tabla: string) => ({
          insert: async (fila: unknown) => {
            insertados.push({ tabla, fila });
            if (resultado instanceof Error) throw resultado;
            return resultado;
          },
        }),
      }) as unknown as ReturnType<DepsAuditoria["cliente"]>,
    log: (m) => logs.push(m),
  };
  return { deps, insertados, logs };
}

describe("crearClienteAdmin", () => {
  it("falla con un error claro si falta la llave secreta, sin mostrar valores", () => {
    const url = "https://proyecto.supabase.co";
    expect(() => crearClienteAdmin({ NEXT_PUBLIC_SUPABASE_URL: url })).toThrow(
      ErrorConfiguracionSupabase,
    );
    try {
      crearClienteAdmin({ NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SECRET_KEY: "  " });
    } catch (e) {
      expect((e as Error).message).toContain("SUPABASE_SECRET_KEY");
      expect((e as Error).message).not.toContain(url);
    }
  });

  it("falla si la URL no es válida", () => {
    expect(() =>
      crearClienteAdmin({ NEXT_PUBLIC_SUPABASE_URL: "no-es-url", SUPABASE_SECRET_KEY: "x" }),
    ).toThrow(/NEXT_PUBLIC_SUPABASE_URL/);
  });

  it("crea el cliente con la configuración completa", () => {
    const c = crearClienteAdmin({
      NEXT_PUBLIC_SUPABASE_URL: "https://proyecto.supabase.co",
      SUPABASE_SECRET_KEY: "sb_secret_de_prueba",
    });
    expect(typeof c.from).toBe("function");
  });
});

describe("registrar (auditoría)", () => {
  it("inserta la fila con llave nula si no se da", async () => {
    const { deps, insertados } = depsFalsas({ error: null });
    await expect(
      registrar({ duenoId: DUENO, actor: "sistema", evento: "espacio_creado", datos: { a: 1 } }, deps),
    ).resolves.toBe(true);
    expect(insertados).toEqual([
      {
        tabla: "auditoria",
        fila: { dueno_id: DUENO, llave_id: null, actor: "sistema", evento: "espacio_creado", datos: { a: 1 } },
      },
    ]);
  });

  it("guarda la llave cuando se da", async () => {
    const { deps, insertados } = depsFalsas({ error: null });
    await registrar({ duenoId: DUENO, llaveId: LLAVE, actor: "persona", evento: "pago", datos: {} }, deps);
    expect(insertados[0]).toMatchObject({ fila: { llave_id: LLAVE, actor: "persona" } });
  });

  it("rechaza actor o ids inválidos sin escribir ni lanzar", async () => {
    const { deps, insertados, logs } = depsFalsas({ error: null });
    const actorMalo = { duenoId: DUENO, actor: "atacante", evento: "x", datos: {} } as unknown as Parameters<
      typeof registrar
    >[0];
    await expect(registrar(actorMalo, deps)).resolves.toBe(false);
    await expect(registrar({ duenoId: "no-uuid", actor: "ia", evento: "x", datos: {} }, deps)).resolves.toBe(false);
    await expect(registrar({ duenoId: DUENO, actor: "ia", evento: "  ", datos: {} }, deps)).resolves.toBe(false);
    expect(insertados).toHaveLength(0);
    expect(logs).toHaveLength(3);
  });

  it("nunca lanza: error de la base, excepción del cliente o falta de configuración", async () => {
    const entrada = { duenoId: DUENO, actor: "dueno", evento: "regla", datos: { secreto: "no-sale" } } as const;

    const conError = depsFalsas({ error: { code: "42501" } });
    await expect(registrar(entrada, conError.deps)).resolves.toBe(false);
    expect(conError.logs.join()).not.toContain("no-sale");

    const conExcepcion = depsFalsas(new Error("caída de red"));
    await expect(registrar(entrada, conExcepcion.deps)).resolves.toBe(false);

    const sinConfig: DepsAuditoria = {
      cliente: () => {
        throw new ErrorConfiguracionSupabase("falta");
      },
      log: () => {
        throw new Error("el log también falla");
      },
    };
    await expect(registrar(entrada, sinConfig)).resolves.toBe(false);
  });
});
