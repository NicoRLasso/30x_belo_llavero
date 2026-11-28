/**
 * Lectura del panel del dueño (S-119). Todo va por la sesión del visitante
 * (llave publicable, RLS por `auth.uid()`): nunca el cliente admin.
 * El filtro por `dueno_id` es redundante con RLS a propósito.
 */
import "server-only";
import type { ClienteSesion } from "@/auth/servidor";
import { inicioPeriodo } from "@/dominio/periodo";
import type { Periodo } from "@/dominio/tipos";
import type { EstadoLlaveDb } from "./tipos-db";

export interface LlavePanel {
  id: string;
  nombre: string;
  relacion: string;
  ciudad: string;
  estado: EstadoLlaveDb;
  periodo: Periodo;
  cupoCop: number;
  gastadoCop: number;
  /** Movimientos del periodo en curso de la llave (S-122: comparativa con remesa). */
  movimientosPeriodo: MovimientoPeriodo[];
  notaEstado: string | null;
}

export interface MovimientoPeriodo {
  montoCop: number;
  costoConversionCop: number;
}

export interface DatosPanel {
  dueno: { nombre: string; ciudad: string; pais: string };
  saldoMicro: number;
  deposito: { metodo: string; montoMicro: number; creadoEn: string } | null;
  llaves: LlavePanel[];
  venceEn: string;
}

/** Fallo de lectura. El mensaje no lleva datos del visitante. */
export class ErrorLecturaPanel extends Error {
  constructor(codigo: string) {
    super(`No se pudo leer el panel (código ${codigo}).`);
    this.name = "ErrorLecturaPanel";
  }
}

/** `null` si el espacio ya no existe (vencido o limpiado). */
export async function leerPanel(
  cliente: ClienteSesion,
  duenoId: string,
  ahora: Date = new Date(),
): Promise<DatosPanel | null> {
  const desde = new Date(
    Math.min(inicioPeriodo("mensual", ahora).getTime(), inicioPeriodo("semanal", ahora).getTime()),
  ).toISOString();

  const [espacio, dueno, saldo, deposito, llaves, movimientos] = await Promise.all([
    cliente.from("espacios").select("expira_en").eq("dueno_id", duenoId).maybeSingle(),
    cliente.from("duenos").select("nombre, ciudad, pais").eq("id", duenoId).maybeSingle(),
    cliente.from("belo_saldos").select("monto_micro").eq("dueno_id", duenoId).maybeSingle(),
    cliente
      .from("belo_depositos")
      .select("metodo, monto_micro, creado_en")
      .eq("dueno_id", duenoId)
      .order("creado_en", { ascending: false })
      .limit(1)
      .maybeSingle(),
    cliente
      .from("llaves")
      .select("id, nombre, relacion, ciudad, estado, periodo, cupo_cop, nota_estado")
      .eq("dueno_id", duenoId)
      .order("creado_en", { ascending: true })
      .order("nombre", { ascending: true }),
    cliente
      .from("movimientos")
      .select("llave_id, monto_cop, costo_conversion_cop, creado_en")
      .eq("dueno_id", duenoId)
      .gte("creado_en", desde),
  ]);

  for (const r of [espacio, dueno, saldo, deposito, llaves, movimientos]) {
    if (r.error) throw new ErrorLecturaPanel(r.error.code);
  }
  // Segunda barrera: un espacio vencido nunca se pinta, aunque su fila siga en la base.
  if (!espacio.data || !(Date.parse(espacio.data.expira_en) > ahora.getTime())) return null;

  const delPeriodo = (llaveId: string, periodo: Periodo) => {
    const inicio = inicioPeriodo(periodo, ahora).getTime();
    return (movimientos.data ?? []).filter(
      (m) => m.llave_id === llaveId && new Date(m.creado_en).getTime() >= inicio,
    );
  };
  const gastado = (llaveId: string, periodo: Periodo): number =>
    delPeriodo(llaveId, periodo).reduce((suma, m) => suma + m.monto_cop, 0);

  return {
    dueno: dueno.data ?? { nombre: "Camilo Ríos", ciudad: "Houston", pais: "EE. UU." },
    saldoMicro: saldo.data?.monto_micro ?? 0,
    deposito: deposito.data
      ? { metodo: deposito.data.metodo, montoMicro: deposito.data.monto_micro, creadoEn: deposito.data.creado_en }
      : null,
    llaves: (llaves.data ?? []).map((l) => ({
      id: l.id,
      nombre: l.nombre,
      relacion: l.relacion,
      ciudad: l.ciudad,
      estado: l.estado,
      periodo: l.periodo,
      cupoCop: l.cupo_cop,
      gastadoCop: gastado(l.id, l.periodo),
      movimientosPeriodo: delPeriodo(l.id, l.periodo).map((m) => ({
        montoCop: m.monto_cop,
        costoConversionCop: m.costo_conversion_cop,
      })),
      notaEstado: l.nota_estado,
    })),
    venceEn: espacio.data.expira_en,
  };
}
