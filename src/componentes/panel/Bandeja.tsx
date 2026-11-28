/**
 * Bandeja de solicitudes de excepción (S-121). Server Component: lee con la
 * sesión del visitante (RLS) y entrega los datos a `BandejaLista`, que resuelve
 * por `POST /api/panel/excepciones/[id]`. Sin solicitudes pendientes no pinta
 * nada (la sección del panel se oculta sola).
 */
import { crearClienteSesion, exigirDueno, NoAutorizado } from "@/auth/servidor";
import { leerSolicitudesPendientes, type SolicitudPendiente } from "@/datos/panel-movimientos";
import { BandejaLista, type SolicitudVista } from "./BandejaLista";
import { puedeSubirLimite } from "./textos-bandeja";

function aVista(s: SolicitudPendiente): SolicitudVista {
  const permiteMotivos = puedeSubirLimite(s.motivos);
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
  return <BandejaLista solicitudes={pendientes.map(aVista)} />;
}
