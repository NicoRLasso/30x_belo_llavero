/**
 * Movimientos del panel (S-121): los últimos 15 del espacio, el más reciente
 * arriba, con lo que costó convertir cada pago. Server Component: lee con la
 * sesión del visitante (RLS). Todo texto de terceros va como texto plano, en `<bdi>`.
 */
import { crearClienteSesion, exigirDueno, NoAutorizado } from "@/auth/servidor";
import { leerMovimientos, type DatosMovimientos, type MovimientoPanel } from "@/datos/panel-movimientos";
import { formatoCop, formatoUsdc } from "@/dominio/dinero";
import { formatoTasa } from "@/telegram/plantillas/pago";
import { fechaHora } from "./fechas";
import { nombreParaMostrar } from "./nombre-comercio";
import { NOMBRES_CATEGORIA } from "./textos-bandeja";

export async function Movimientos() {
  let datos: DatosMovimientos;
  try {
    const { duenoId } = await exigirDueno();
    datos = await leerMovimientos(await crearClienteSesion(), duenoId);
  } catch (e) {
    if (e instanceof NoAutorizado) return null; // la página ya lleva a la entrada
    console.error("[panel] No se pudieron leer los movimientos.");
    return (
      <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
        No pudimos cargar los movimientos. Recarga la página en unos segundos.
      </p>
    );
  }

  return (
    <section aria-labelledby="titulo-movimientos" className="flex flex-col gap-3">
      <h2 id="titulo-movimientos" className="text-base font-semibold text-stone-900">
        Últimos movimientos
      </h2>
      {datos.movimientos.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-stone-300 bg-white p-5 text-sm text-stone-700">
          Todavía no hay pagos. Cuando alguien pague con su llave, aparece aquí sin que recargues la página.
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-stone-200 overflow-hidden rounded-2xl border border-stone-200 bg-white">
          {datos.movimientos.map((m) => (
            <Fila key={m.id} m={m} nombreDueno={datos.nombreDueno} />
          ))}
        </ul>
      )}
    </section>
  );
}

function Fila({ m, nombreDueno }: { m: MovimientoPanel; nombreDueno: string | null }) {
  return (
    <li className="flex flex-col gap-1.5 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="break-words text-base font-semibold text-stone-900">
            <bdi>{nombreParaMostrar(m.comercio)}</bdi>
            {m.ciudad ? (
              <span className="font-normal text-stone-600">
                {", "}
                <bdi>{nombreParaMostrar(m.ciudad)}</bdi>
              </span>
            ) : null}
          </p>
          <p className="text-xs text-stone-600">
            {fechaHora(m.creadoEn)}
            {m.persona ? (
              <>
                {" · "}
                <bdi>{m.persona}</bdi>
              </>
            ) : null}
          </p>
        </div>
        <p className="shrink-0 text-xl font-semibold tabular-nums text-stone-900">{formatoCop(m.montoCop)}</p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Chip tono="neutro">{NOMBRES_CATEGORIA[m.categoria]}</Chip>
        {m.comercioNuevo ? <Chip tono="aviso">Comercio nuevo</Chip> : null}
        {m.conExcepcion ? (
          <Chip tono="ok">
            {"Excepción aprobada por "}
            {nombreDueno ? <bdi>{nombreDueno}</bdi> : "ti"}
          </Chip>
        ) : null}
      </div>
      <p className="text-xs tabular-nums text-stone-500">
        {`${formatoUsdc(m.usdcMicro)} · tasa ${formatoTasa(m.tasaAplicada)} · costo de conversión ${formatoCop(m.costoConversionCop)}`}
      </p>
    </li>
  );
}

function Chip({ tono, children }: { tono: "neutro" | "aviso" | "ok"; children: React.ReactNode }) {
  const colores =
    tono === "aviso"
      ? "bg-amber-100 text-amber-950"
      : tono === "ok"
        ? "bg-teal-100 text-teal-950"
        : "bg-stone-100 text-stone-800";
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${colores}`}>{children}</span>;
}
