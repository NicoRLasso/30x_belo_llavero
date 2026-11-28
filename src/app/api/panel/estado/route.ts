/**
 * GET /api/panel/estado (S-107): estado del espacio de la sesión para el panel
 * y para el verificador. Lee con la sesión (RLS por `auth.uid()`), no con la
 * llave secreta, y elige columnas una por una: nunca devuelve tokens de
 * invitación, hashes, `ip_hash` ni el chat de Telegram (solo si hay uno).
 */
import { crearClienteSesion, exigirDueno, NoAutorizado } from "@/auth/servidor";
import { inicioPeriodo } from "@/dominio/periodo";

export const dynamic = "force-dynamic";

const SIN_CACHE = { "Cache-Control": "private, no-store" } as const;

export async function GET(): Promise<Response> {
  let duenoId: string;
  try {
    ({ duenoId } = await exigirDueno());
  } catch (e) {
    if (e instanceof NoAutorizado) {
      return Response.json({ ok: false, motivo: "NO_AUTORIZADO" }, { status: 401, headers: SIN_CACHE });
    }
    console.error("[panel] No se pudo validar la sesión.");
    return Response.json({ ok: false, motivo: "ERROR_SESION" }, { status: 500, headers: SIN_CACHE });
  }

  try {
    const cliente = await crearClienteSesion();
    const ahora = new Date();
    const desde = new Date(
      Math.min(inicioPeriodo("mensual", ahora).getTime(), inicioPeriodo("semanal", ahora).getTime()),
    ).toISOString();

    // El filtro por dueno_id es redundante con RLS a propósito: defensa en profundidad.
    const [saldos, llaves, periodo, recientes, solicitudes, intentos] = await Promise.all([
      cliente.from("belo_saldos").select("moneda, monto_micro").eq("dueno_id", duenoId),
      cliente
        .from("llaves")
        .select(
          "id, nombre, relacion, ciudad, estado, periodo, cupo_cop, tope_pago_cop, categorias, max_pagos_dia, nota_estado, telegram_chat_id",
        )
        .eq("dueno_id", duenoId)
        .order("creado_en", { ascending: true })
        .order("nombre", { ascending: true }),
      cliente.from("movimientos").select("llave_id, monto_cop, creado_en").eq("dueno_id", duenoId).gte("creado_en", desde),
      cliente
        .from("movimientos")
        .select(
          "id, llave_id, monto_cop, usdc_micro, tasa_aplicada, costo_conversion_cop, comercio_nombre, comercio_ciudad, categoria, comercio_nuevo, excepcion_id, creado_en",
        )
        .eq("dueno_id", duenoId)
        .order("creado_en", { ascending: false })
        .limit(10),
      cliente
        .from("solicitudes_excepcion")
        .select("id, llave_id, intento_id, motivos_bloqueo, motivo_persona, creado_en")
        .eq("dueno_id", duenoId)
        .eq("estado", "pendiente")
        .order("creado_en", { ascending: true }),
      cliente
        .from("intentos_pago")
        .select("id, llave_id, estado, comercio_nombre, monto_cop, creado_en")
        .eq("dueno_id", duenoId)
        .order("creado_en", { ascending: false })
        .limit(5),
    ]);

    for (const r of [saldos, llaves, periodo, recientes, solicitudes, intentos]) {
      if (r.error) throw new Error(`consulta rechazada (código ${r.error.code})`);
    }

    const filasLlaves = llaves.data ?? [];
    const nombreDe = new Map(filasLlaves.map((l) => [l.id, l.nombre]));
    const gastado = (llaveId: string, p: "mensual" | "semanal"): number => {
      const inicio = inicioPeriodo(p, ahora).getTime();
      return (periodo.data ?? [])
        .filter((m) => m.llave_id === llaveId && new Date(m.creado_en).getTime() >= inicio)
        .reduce((suma, m) => suma + m.monto_cop, 0);
    };

    const cuerpo = {
      ok: true as const,
      saldo: (saldos.data ?? []).map((s) => ({ moneda: s.moneda, montoMicro: s.monto_micro })),
      llaves: filasLlaves.map((l) => ({
        id: l.id,
        nombre: l.nombre,
        relacion: l.relacion,
        ciudad: l.ciudad,
        estado: l.estado,
        periodo: l.periodo,
        cupoCop: l.cupo_cop,
        topePagoCop: l.tope_pago_cop,
        categorias: l.categorias,
        maxPagosDia: l.max_pagos_dia,
        notaEstado: l.nota_estado,
        gastadoPeriodoCop: gastado(l.id, l.periodo === "semanal" ? "semanal" : "mensual"),
        tieneChat: l.telegram_chat_id !== null,
      })),
      movimientos: (recientes.data ?? []).map((m) => ({
        id: m.id,
        llaveId: m.llave_id,
        llaveNombre: nombreDe.get(m.llave_id) ?? null,
        comercio: m.comercio_nombre,
        ciudad: m.comercio_ciudad,
        categoria: m.categoria,
        montoCop: m.monto_cop,
        usdcMicro: m.usdc_micro,
        tasaAplicada: m.tasa_aplicada,
        costoConversionCop: m.costo_conversion_cop,
        comercioNuevo: m.comercio_nuevo,
        conExcepcion: m.excepcion_id !== null,
        creadoEn: m.creado_en,
      })),
      solicitudesPendientes: (solicitudes.data ?? []).map((s) => ({
        id: s.id,
        llaveId: s.llave_id,
        llaveNombre: nombreDe.get(s.llave_id) ?? null,
        intentoId: s.intento_id,
        motivos: s.motivos_bloqueo,
        motivoPersona: s.motivo_persona,
        creadoEn: s.creado_en,
      })),
      intentos: (intentos.data ?? []).map((i) => ({
        id: i.id,
        llaveId: i.llave_id,
        estado: i.estado,
        comercio: i.comercio_nombre,
        montoCop: i.monto_cop,
        creadoEn: i.creado_en,
      })),
    };
    return Response.json(cuerpo, { status: 200, headers: SIN_CACHE });
  } catch (e) {
    console.error(`[panel] ${e instanceof Error ? e.message : "No se pudo leer el estado."}`);
    return Response.json({ ok: false, motivo: "ERROR_LECTURA" }, { status: 500, headers: SIN_CACHE });
  }
}
