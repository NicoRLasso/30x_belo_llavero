import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Llave } from "@/datos/llaves";
import type { ContextoBot, DepsBot } from "../contexto";

vi.mock("server-only", () => ({}));

const m = vi.hoisted(() => ({ aceptar: vi.fn() }));
vi.mock("@/vinculacion/invitaciones", () => ({ aceptarInvitacion: m.aceptar }));
vi.mock("../enrutador", () => ({
  MENSAJE_SIN_LLAVE: "Este chat no tiene una llave. Pídele a quien te la dio un enlace de invitación.",
}));

const { manejarStart } = await import("./start");

const TOKEN = "Zy9_-".repeat(8) + "abc";

const LLAVE: Llave = {
  id: "11111111-1111-4111-8111-111111111111",
  dueno_id: "22222222-2222-4222-8222-222222222222",
  nombre: "Gloria",
  relacion: "madre",
  ciudad: "Bogotá",
  estado: "activa",
  telegram_chat_id: 990000001,
  periodo: "mensual",
  cupo_cop: 800_000,
  tope_pago_cop: 200_000,
  categorias: ["mercado"],
  max_pagos_dia: 5,
  nota_estado: null,
  creado_en: "2026-11-28T00:00:00Z",
};

function ctx(texto: string | null, llave: Llave | null = null): ContextoBot {
  return { chatId: 990000001, llave, texto } as ContextoBot;
}

function deps() {
  const enviar = vi.fn(async () => ({ messageId: 1 }));
  const d = { telegram: { enviar, editar: vi.fn(), responderCallback: vi.fn() } } as unknown as DepsBot;
  return { d, enviar };
}

const OK = {
  ok: true,
  llave: { id: LLAVE.id, nombre: "Gloria" },
  nombreDueno: "Camilo Ríos",
  disponibleCop: 428_000,
  movidoDesdeOtroEspacio: false,
};
const GENERICO = "Este enlace ya no sirve. Pídele a quien te dio la llave que te mande uno nuevo.";

beforeEach(() => m.aceptar.mockReset());

describe("manejarStart", () => {
  it("token válido: bienvenida con lo disponible y sin el token", async () => {
    m.aceptar.mockResolvedValue(OK);
    const { d, enviar } = deps();
    await manejarStart(ctx(`/start ${TOKEN}`), d);
    expect(m.aceptar).toHaveBeenCalledWith({ token: TOKEN, chatId: 990000001 });
    expect(enviar).toHaveBeenCalledTimes(1);
    expect(enviar).toHaveBeenCalledWith(
      990000001,
      "Hola, Gloria. Te damos la bienvenida a Belo Llavero.\nCamilo te dio una llave: puedes pagar en tiendas con su plata, sin tener cuenta ni tarjeta.\nTienes $428.000 disponibles este mes.\nPara pagar, mándame la foto del código QR de la tienda. Yo leo cuánto es y tú confirmas.\nCamilo ve cada pago y decide lo que se salga de las reglas.\n\nElige una opción:",
      expect.any(Array),
    );
    expect(JSON.stringify(enviar.mock.calls)).not.toContain(TOKEN);
  });

  it("si el chat se movió desde otro espacio, añade la línea del aviso", async () => {
    m.aceptar.mockResolvedValue({ ...OK, movidoDesdeOtroEspacio: true });
    const { d, enviar } = deps();
    await manejarStart(ctx(`/start@llavero_bot ${TOKEN}`), d);
    expect(m.aceptar).toHaveBeenCalledWith({ token: TOKEN, chatId: 990000001 });
    const texto = (enviar.mock.calls[0] as unknown as [number, string])[1];
    expect(texto.split("\n")).toEqual([
      "Hola, Gloria. Te damos la bienvenida a Belo Llavero.",
      "Camilo te dio una llave: puedes pagar en tiendas con su plata, sin tener cuenta ni tarjeta.",
      "Tienes $428.000 disponibles este mes.",
      "Para pagar, mándame la foto del código QR de la tienda. Yo leo cuánto es y tú confirmas.",
      "Camilo ve cada pago y decide lo que se salga de las reglas.",
      "Este chat estaba vinculado a otro espacio de prueba; ahora quedó en este.",
      "",
      "Elige una opción:",
    ]);
  });

  it.each(["USADA", "VENCIDA", "INVALIDA"] as const)("token %s: el mismo mensaje genérico", async (motivo) => {
    m.aceptar.mockResolvedValue({ ok: false, motivo });
    const { d, enviar } = deps();
    await manejarStart(ctx(`/start ${TOKEN}`), d);
    expect(enviar).toHaveBeenCalledWith(990000001, GENERICO);
  });

  it("llave congelada: aviso propio, sin el token", async () => {
    m.aceptar.mockResolvedValue({ ok: false, motivo: "LLAVE_CONGELADA" });
    const { d, enviar } = deps();
    await manejarStart(ctx(`/start ${TOKEN}`), d);
    expect(enviar).toHaveBeenCalledWith(990000001, "Tu llave está congelada por ahora. Habla con quien te la dio.");
  });

  it("más de un argumento: genérico sin consultar", async () => {
    const { d, enviar } = deps();
    await manejarStart(ctx(`/start ${TOKEN} otro`), d);
    expect(m.aceptar).not.toHaveBeenCalled();
    expect(enviar).toHaveBeenCalledWith(990000001, GENERICO);
  });

  it("/start sin token en un chat sin llave: el mensaje fijo", async () => {
    const { d, enviar } = deps();
    await manejarStart(ctx("/start"), d);
    expect(m.aceptar).not.toHaveBeenCalled();
    expect(enviar).toHaveBeenCalledWith(990000001, "Este chat no tiene una llave. Pídele a quien te la dio un enlace de invitación.");
  });

  it("/start sin token con llave activa: ya la tiene", async () => {
    const { d, enviar } = deps();
    await manejarStart(ctx("/start", LLAVE), d);
    expect(enviar).toHaveBeenCalledWith(990000001, "Ya tienes tu llave activa.\n\nElige una opción:", expect.any(Array));
  });

  it("/start sin token con llave congelada: no dice que está activa", async () => {
    const { d, enviar } = deps();
    await manejarStart(ctx("/start", { ...LLAVE, estado: "congelada" }), d);
    expect(enviar).toHaveBeenCalledWith(990000001, "Tu llave no está activa por ahora. Habla con quien te la dio.");
  });

  it("los envíos no llevan parse_mode (solo chat, texto y botones)", async () => {
    m.aceptar.mockResolvedValue(OK);
    const { d, enviar } = deps();
    await manejarStart(ctx(`/start ${TOKEN}`), d);
    expect((enviar.mock.calls[0] as unknown[]).length).toBe(3);
  });
});
