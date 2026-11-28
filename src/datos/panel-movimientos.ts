/**
 * Lectura de movimientos y solicitudes pendientes del panel (S-121). Todo va
 * por la sesión del visitante (llave publicable, RLS): nunca el cliente admin.
 * El filtro por `dueno_id` es redundante con RLS a propósito.
 */
import "server-only";
import { z } from "zod";
import type { ClienteSesion } from "@/auth/servidor";
import type { Categoria, MotivoExcepcion, Periodo } from "@/dominio/tipos";
import type { OrigenBorrador } from "./tipos-db";

export const MAX_MOVIMIENTOS = 15;

export interface MovimientoPanel {
  id: string;
  creadoEn: string;
  persona: string | null;
  comercio: string;
  ciudad: string;
  categoria: Categoria;
  montoCop: number;
  usdcMicro: number;
  tasaAplicada: number;
  costoConversionCop: number;
  comercioNuevo: boolean;
  conExcepcion: boolean;
}

export interface DatosMovimientos {
  movimientos: MovimientoPanel[];
  /** Primer nombre del dueño, para "Excepción aprobada por Camilo". */
  nombreDueno: string | null;
}

export interface BorradorPanel {
  resumen: string;
  opciones: { unaVez: string; subirLimite: string | null; rechazar: string };
}

export interface SolicitudPendiente {
  id: string;
  creadoEn: string;
  persona: string;
  comercio: string;
  ciudad: string;
  categoria: Categoria | null;
  montoCop: number | null;
  motivos: MotivoExcepcion[];
  motivoPersona: string | null;
  /** `null` si el borrador guardado no tiene la forma esperada. */
  borrador: BorradorPanel | null;
  borradorOrigen: OrigenBorrador;
  topePagoCop: number;
  cupoCop: number;
  periodo: Periodo;
  maxPagosDia: number;
}

/** Fallo de lectura. El mensaje no lleva datos del visitante. */
export class ErrorLecturaMovimientos extends Error {
  constructor(codigo: string) {
    super(`No se pudo leer el panel (código ${codigo}).`);
    this.name = "ErrorLecturaMovimientos";
  }
}

const Borrador = z.object({
  resumen: z.string().max(2_000),
  opciones: z.object({
    unaVez: z.string().max(500),
    subirLimite: z.string().max(500).nullable(),
    rechazar: z.string().max(500),
  }),
});

export function leerBorrador(json: unknown): BorradorPanel | null {
  const r = Borrador.safeParse(json);
  return r.success ? r.data : null;
}

function primerNombre(nombre: string | null | undefined): string | null {
  const p = nombre?.trim().split(/\s+/)[0];
  return p ? p : null;
}

export async function leerMovimientos(cliente: ClienteSesion, duenoId: string): Promise<DatosMovimientos> {
  const [movs, llaves, dueno] = await Promise.all([
    cliente
      .from("movimientos")
      .select(
        "id, llave_id, monto_cop, usdc_micro, tasa_aplicada, costo_conversion_cop, comercio_nombre, comercio_ciudad, categoria, comercio_nuevo, excepcion_id, creado_en",
      )
      .eq("dueno_id", duenoId)
      .order("creado_en", { ascending: false })
      .limit(MAX_MOVIMIENTOS),
    cliente.from("llaves").select("id, nombre").eq("dueno_id", duenoId),
    cliente.from("duenos").select("nombre").eq("id", duenoId).maybeSingle(),
  ]);
  for (const r of [movs, llaves, dueno]) {
    if (r.error) throw new ErrorLecturaMovimientos(r.error.code);
  }
  const nombreDe = new Map((llaves.data ?? []).map((l) => [l.id, l.nombre]));
  return {
    nombreDueno: primerNombre(dueno.data?.nombre),
    movimientos: (movs.data ?? []).map((m) => ({
      id: m.id,
      creadoEn: m.creado_en,
      persona: nombreDe.get(m.llave_id) ?? null,
      comercio: m.comercio_nombre,
      ciudad: m.comercio_ciudad,
      categoria: m.categoria,
      montoCop: m.monto_cop,
      usdcMicro: m.usdc_micro,
      tasaAplicada: m.tasa_aplicada,
      costoConversionCop: m.costo_conversion_cop,
      comercioNuevo: m.comercio_nuevo,
      conExcepcion: m.excepcion_id !== null,
    })),
  };
}

export async function leerSolicitudesPendientes(
  cliente: ClienteSesion,
  duenoId: string,
): Promise<SolicitudPendiente[]> {
  const solicitudes = await cliente
    .from("solicitudes_excepcion")
    .select("id, llave_id, intento_id, motivos_bloqueo, motivo_persona, borrador, borrador_origen, creado_en")
    .eq("dueno_id", duenoId)
    .eq("estado", "pendiente")
    .order("creado_en", { ascending: true });
  if (solicitudes.error) throw new ErrorLecturaMovimientos(solicitudes.error.code);
  const filas = solicitudes.data ?? [];
  if (filas.length === 0) return [];

  const [llaves, intentos] = await Promise.all([
    cliente
      .from("llaves")
      .select("id, nombre, periodo, cupo_cop, tope_pago_cop, max_pagos_dia")
      .eq("dueno_id", duenoId),
    cliente
      .from("intentos_pago")
      .select("id, comercio_nombre, comercio_ciudad, categoria, monto_cop")
      .eq("dueno_id", duenoId)
      .in(
        "id",
        filas.map((f) => f.intento_id),
      ),
  ]);
  for (const r of [llaves, intentos]) {
    if (r.error) throw new ErrorLecturaMovimientos(r.error.code);
  }
  const llavePor = new Map((llaves.data ?? []).map((l) => [l.id, l]));
  const intentoPor = new Map((intentos.data ?? []).map((i) => [i.id, i]));

  return filas.flatMap((f): SolicitudPendiente[] => {
    const llave = llavePor.get(f.llave_id);
    if (!llave) return [];
    const intento = intentoPor.get(f.intento_id);
    return [
      {
        id: f.id,
        creadoEn: f.creado_en,
        persona: llave.nombre,
        comercio: intento?.comercio_nombre ?? "un comercio",
        ciudad: intento?.comercio_ciudad ?? "",
        categoria: intento?.categoria ?? null,
        montoCop: intento?.monto_cop ?? null,
        motivos: f.motivos_bloqueo,
        motivoPersona: f.motivo_persona,
        borrador: leerBorrador(f.borrador),
        borradorOrigen: f.borrador_origen,
        topePagoCop: llave.tope_pago_cop,
        cupoCop: llave.cupo_cop,
        periodo: llave.periodo,
        maxPagosDia: llave.max_pagos_dia,
      },
    ];
  });
}
