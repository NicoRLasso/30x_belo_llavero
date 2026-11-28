import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const exigirDueno = vi.fn();
const reiniciarEspacio = vi.fn();
const rpc = vi.fn();

vi.mock("@/auth/servidor", () => ({
  exigirDueno: () => exigirDueno(),
  NoAutorizado: class NoAutorizado extends Error {},
}));
vi.mock("@/demo/espacio", () => ({
  reiniciarEspacio: (...a: unknown[]) => reiniciarEspacio(...a),
}));

vi.mock("@/datos/admin", () => ({ crearClienteAdmin: () => ({ rpc }) }));

import { NoAutorizado } from "@/auth/servidor";
import { POST } from "./route";

const A = "a0000000-0000-4000-8000-0000000000a7";
const B = "b0000000-0000-4000-8000-0000000000b7";

function peticion(opciones: { cuerpo?: string; cabeceras?: Record<string, string>; query?: string } = {}) {
  return new Request(`http://localhost:3000/api/demo/reiniciar${opciones.query ?? ""}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...opciones.cabeceras },
    body: opciones.cuerpo ?? "{}",
  });
}

beforeEach(() => {
  exigirDueno.mockReset();
  reiniciarEspacio.mockReset();
  reiniciarEspacio.mockResolvedValue({ vinculoConservado: false });
  rpc.mockReset();
  rpc.mockResolvedValue({ data: true, error: null });
  process.env.APP_URL = "http://localhost:3000";
});

describe("POST /api/demo/reiniciar", () => {
  it("sin sesión responde 401 y no reinicia nada", async () => {
    exigirDueno.mockRejectedValue(new NoAutorizado());
    const r = await POST(peticion());
    expect(r.status).toBe(401);
    expect(reiniciarEspacio).not.toHaveBeenCalled();
  });

  it("reinicia el espacio de la sesión y responde { ok, ms }", async () => {
    exigirDueno.mockResolvedValue({ duenoId: A });
    const r = await POST(peticion());
    expect(r.status).toBe(200);
    const cuerpo = (await r.json()) as { ok: boolean; ms: number };
    expect(cuerpo.ok).toBe(true);
    expect(typeof cuerpo.ms).toBe("number");
    expect(reiniciarEspacio).toHaveBeenCalledWith(A, { mantenerVinculo: false });
  });

  it("un identificador de otro espacio en cuerpo, query o cabeceras se ignora", async () => {
    exigirDueno.mockResolvedValue({ duenoId: A });
    const r = await POST(
      peticion({
        cuerpo: JSON.stringify({ mantenerVinculo: true, duenoId: B, dueno_id: B, espacio: B }),
        cabeceras: { "x-dueno-id": B, "x-espacio": B },
        query: `?duenoId=${B}&espacio=${B}`,
      }),
    );
    expect(r.status).toBe(200);
    expect(reiniciarEspacio).toHaveBeenCalledTimes(1);
    expect(reiniciarEspacio).toHaveBeenCalledWith(A, { mantenerVinculo: true });
  });

  it("rechaza un cuerpo inválido sin reiniciar", async () => {
    exigirDueno.mockResolvedValue({ duenoId: A });
    expect((await POST(peticion({ cuerpo: "{no es json" }))).status).toBe(400);
    expect((await POST(peticion({ cuerpo: JSON.stringify({ mantenerVinculo: "si" }) }))).status).toBe(400);
    expect(reiniciarEspacio).not.toHaveBeenCalled();
  });

  it("acepta un cuerpo vacío", async () => {
    exigirDueno.mockResolvedValue({ duenoId: A });
    expect((await POST(peticion({ cuerpo: "" }))).status).toBe(200);
  });

  it("rechaza un Origin que no es el de APP_URL", async () => {
    exigirDueno.mockResolvedValue({ duenoId: A });
    const r = await POST(peticion({ cabeceras: { origin: "https://otro.example" } }));
    expect(r.status).toBe(403);
    expect(reiniciarEspacio).not.toHaveBeenCalled();
  });

  it("si falla el reinicio responde 500 sin filtrar detalles", async () => {
    exigirDueno.mockResolvedValue({ duenoId: A });
    reiniciarEspacio.mockRejectedValue(new Error("detalle interno"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const r = await POST(peticion());
    expect(r.status).toBe(500);
    expect(JSON.stringify(await r.json())).not.toContain("detalle interno");
  });

  it("llama a espacios_marcar_reinicio con el dueño de la sesión y 60 s", async () => {
    exigirDueno.mockResolvedValue({ duenoId: A });
    await POST(peticion({ cuerpo: JSON.stringify({ duenoId: B }) }));
    expect(rpc).toHaveBeenCalledWith("espacios_marcar_reinicio", { p_dueno_id: A, p_min_segundos: 60 });
  });

  it("segundo reinicio a los 10 s: 429 REINICIO_MUY_SEGUIDO; a los 61 s: 200", async () => {
    exigirDueno.mockResolvedValue({ duenoId: A });
    // Imita la función SQL: marca solo si pasaron al menos p_min_segundos.
    let ahora = 1_000_000;
    let ultimo: number | null = null;
    rpc.mockImplementation(async (_f: string, a: { p_min_segundos: number }) => {
      if (ultimo === null || ultimo < ahora - a.p_min_segundos * 1000) {
        ultimo = ahora;
        return { data: true, error: null };
      }
      return { data: false, error: null };
    });
    expect((await POST(peticion())).status).toBe(200);
    ahora += 10_000;
    const r = await POST(peticion());
    expect(r.status).toBe(429);
    expect(await r.json()).toEqual({ ok: false, motivo: "REINICIO_MUY_SEGUIDO" });
    expect(reiniciarEspacio).toHaveBeenCalledTimes(1);
    ahora += 51_000; // 61 s desde el primero
    expect((await POST(peticion())).status).toBe(200);
    expect(reiniciarEspacio).toHaveBeenCalledTimes(2);
  });

  it("si no se puede marcar el reinicio, no reinicia (falla cerrado)", async () => {
    exigirDueno.mockResolvedValue({ duenoId: A });
    vi.spyOn(console, "error").mockImplementation(() => {});
    rpc.mockResolvedValue({ data: null, error: { code: "42883" } });
    expect((await POST(peticion())).status).toBe(500);
    rpc.mockRejectedValue(new Error("red"));
    expect((await POST(peticion())).status).toBe(500);
    expect(reiniciarEspacio).not.toHaveBeenCalled();
  });
});
