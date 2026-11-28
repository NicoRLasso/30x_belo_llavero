import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { ErrorSiembra, reiniciarEspacio, sembrarEspacio, type ClienteSiembra } from "./espacio";

const A = "a0000000-0000-4000-8000-0000000000a7";

function cliente(respuesta: { data: unknown; error: { code?: string; message: string } | null }) {
  const llamadas: { funcion: string; args: Record<string, string | boolean> }[] = [];
  const rpc = async (funcion: string, args: Record<string, string | boolean>) => {
    llamadas.push({ funcion, args });
    return respuesta;
  };
  const c = { rpc } as ClienteSiembra;
  return { c, llamadas };
}

describe("sembrarEspacio", () => {
  it("llama a sembrar_espacio solo con el id del espacio", async () => {
    const { c, llamadas } = cliente({ data: true, error: null });
    await sembrarEspacio(A, c);
    expect(llamadas).toEqual([{ funcion: "sembrar_espacio", args: { p_dueno: A } }]);
  });

  it("rechaza un identificador que no es uuid sin llamar a la base", async () => {
    const { c, llamadas } = cliente({ data: true, error: null });
    await expect(sembrarEspacio("no-es-uuid", c)).rejects.toThrow();
    expect(llamadas).toHaveLength(0);
  });

  it("traduce el error de la base sin filtrar su mensaje", async () => {
    const { c } = cliente({ data: null, error: { code: "XX000", message: "detalle interno secreto" } });
    const e = await sembrarEspacio(A, c).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ErrorSiembra);
    expect((e as ErrorSiembra).message).not.toContain("secreto");
    expect((e as ErrorSiembra).motivo).toBe("ERROR_SIEMBRA");
  });

  it("distingue un espacio inexistente", async () => {
    const { c } = cliente({ data: null, error: { code: "P0001", message: "ESPACIO_INEXISTENTE" } });
    const e = await sembrarEspacio(A, c).catch((x: unknown) => x);
    expect((e as ErrorSiembra).motivo).toBe("ESPACIO_INEXISTENTE");
  });
});

describe("reiniciarEspacio", () => {
  it("pasa el id y la opción de mantener el vínculo", async () => {
    const { c, llamadas } = cliente({ data: true, error: null });
    const r = await reiniciarEspacio(A, { mantenerVinculo: true }, c);
    expect(r).toEqual({ vinculoConservado: true });
    expect(llamadas).toEqual([
      { funcion: "reiniciar_espacio", args: { p_dueno: A, p_mantener_vinculo: true } },
    ]);
  });

  it("falla si la base devuelve algo que no es booleano", async () => {
    const { c } = cliente({ data: { raro: 1 }, error: null });
    await expect(reiniciarEspacio(A, { mantenerVinculo: false }, c)).rejects.toThrow();
  });
});
