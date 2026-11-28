/**
 * Bandeja de solicitudes de excepción (S-121). Server Component: lee con la
 * sesión del visitante (RLS) y entrega los datos a `BandejaLista`, que resuelve
 * por `POST /api/panel/excepciones/[id]`. Sin solicitudes pendientes no pinta
 * nada (la sección del panel se oculta sola).
 */
import { crearClienteSesion, exigirDueno, NoAutorizado } from "@/auth/servidor";
import { leerPanel } from "@/datos/panel";
import { leerSolicitudesPendientes, type SolicitudPendiente } from "@/datos/panel-movimientos";
import { BandejaLista, type SolicitudVista } from "./BandejaLista";
import { puedeSubirLimite } from "./textos-bandeja";

/**
 * Gastado del periodo por nombre de llave, el mismo que calcula el panel
 * (`leerPanel`). La solicitud no trae el id de la llave, así que se cruza por el
 * nombre; si hubiera dos llaves con el mismo nombre se toma la que más ha gastado
 * (el mínimo nunca queda corto) y el servidor vuelve a validar. `null` = no se pudo leer.
 */
type Gastados = ReadonlyMap<string, number> | null;

function aVista(s: SolicitudPendiente, gastados: Gastados): SolicitudVista {
  const gastado = gastados?.get(s.persona) ?? null;
  // Sin el gastado no se propone un valor para el cupo: la bandeja ofrece solo aprobar o rechazar.
  const sinGastado = s.motivos.includes("supera_cupo") && gastado === null;
  const permiteMotivos = puedeSubirLimite(s.motivos) && s.montoCop !== null && !sinGastado;
  return {
    id: s.id,
    creadoEn: s.creadoEn,
    persona: s.persona,
    comercio: s.comercio,
    ciudad: s.ciudad,
    categoria: s.categoria,
    montoCop: s.montoCop,
    motivos: s.motivos,
    motivoPersona: s.motivoPersona,
    resumen: s.borrador?.resumen ?? null,
    origenIa: s.borradorOrigen === "ia",
    opciones: s.borrador?.opciones ?? null,
    // El borrador dice si ofrece subir el límite; los datos confirman que S-118 lo aceptará.
    puedeSubir: permiteMotivos && (s.borrador === null || s.borrador.opciones.subirLimite !== null),
    topePagoCop: s.topePagoCop,
    cupoCop: s.cupoCop,
    periodo: s.periodo,
    maxPagosDia: s.maxPagosDia,
    gastadoPeriodoCop: gastado ?? 0,
  };
}

export async function Bandeja() {
  let pendientes: SolicitudPendiente[];
  try {
    const { duenoId } = await exigirDueno();
    pendientes = await leerSolicitudesPendientes(await crearClienteSesion(), duenoId);
  } catch (e) {
    if (e instanceof NoAutorizado) return null; // la página ya lleva a la entrada
    console.error("[panel] No se pudo leer la bandeja.");
    return (
      <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
        No pudimos cargar tus solicitudes. Recarga la página en unos segundos.
      </p>
    );
  }
  let gastados: Gastados = new Map();
  if (pendientes.some((s) => s.motivos.includes("supera_cupo"))) {
    try {
      const { duenoId } = await exigirDueno();
      const panel = await leerPanel(await crearClienteSesion(), duenoId);
      const porNombre = new Map<string, number>();
      for (const l of panel?.llaves ?? []) porNombre.set(l.nombre, Math.max(porNombre.get(l.nombre) ?? 0, l.gastadoCop));
      gastados = porNombre;
    } catch {
      console.error("[panel] No se pudo leer lo gastado para la bandeja.");
      gastados = null;
    }
  }
  return <BandejaLista solicitudes={pendientes.map((s) => aVista(s, gastados))} />;
}
