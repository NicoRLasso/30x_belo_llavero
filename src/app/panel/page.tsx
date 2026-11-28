/**
 * Panel del dueño (S-119). Server Component: `exigirDueno()` primero y lectura
 * por RLS con la sesión del visitante. Los huecos `#pruebalo`, `#bandeja`,
 * `#movimientos` y `#comparativa` los llenan S-120, S-121 y S-122.
 */
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { crearClienteSesion, exigirDueno, NoAutorizado } from "@/auth/servidor";
import { BotonReinicio } from "@/componentes/panel/BotonReinicio";
import { Bandeja } from "@/componentes/panel/Bandeja";
import { fechaHora } from "@/componentes/panel/fechas";
import { ListaLlaves } from "@/componentes/panel/ListaLlaves";
import { Movimientos } from "@/componentes/panel/Movimientos";
import { PruebaloTu } from "@/componentes/panel/PruebaloTu";
import { TarjetaRemesa, type DatosTarjetaRemesa } from "@/componentes/panel/TarjetaRemesa";
import { TarjetaSaldo } from "@/componentes/panel/TarjetaSaldo";
import { resolverSpread } from "@/belo/calculo";
import { calcularComparativaRemesa } from "@/comparativa/calculo";
import { leerPanel, type DatosPanel } from "@/datos/panel";

export const dynamic = "force-dynamic";

const A_ENTRADA_VENCIDO = "/?vencido=1";

export default async function Panel() {
  let datos: DatosPanel | null;
  try {
    const { duenoId } = await exigirDueno();
    datos = await leerPanel(await crearClienteSesion(), duenoId);
  } catch (e) {
    if (e instanceof NoAutorizado) {
      // Con cookie de sesión pero sin espacio vigente: venció. Sin cookie: primera visita.
      const conSesion = (await cookies()).getAll().some((c) => c.name.startsWith("sb-"));
      redirect(conSesion ? A_ENTRADA_VENCIDO : "/");
    }
    console.error("[panel] No se pudo leer el panel.");
    return <ErrorPanel />;
  }
  if (!datos) redirect(A_ENTRADA_VENCIDO);

  return (
    <main className="flex flex-col gap-6">
      <TarjetaSaldo saldoMicro={datos.saldoMicro} deposito={datos.deposito} dueno={datos.dueno} />
      <section id="pruebalo" className="empty:hidden">
        <PruebaloTu />
      </section>
      <section id="bandeja" className="empty:hidden">
        <Bandeja />
      </section>
      <ListaLlaves llaves={datos.llaves} />
      <section id="movimientos" className="empty:hidden">
        <Movimientos />
      </section>
      <section id="comparativa" className="empty:hidden">
        <TarjetaRemesa datos={datosRemesa(datos)} />
      </section>
      <footer className="flex flex-col gap-3 border-t border-stone-300 pt-5">
        <BotonReinicio />
        <p className="text-xs text-stone-500">{`Tu espacio de prueba vence el ${fechaHora(datos.venceEn)}`}</p>
      </footer>
    </main>
  );
}

/** Llave de la historia de S-122: la primera con movimientos en su periodo. */
function datosRemesa(datos: DatosPanel): DatosTarjetaRemesa | null {
  const llave = datos.llaves.find((l) => l.movimientosPeriodo.length > 0) ?? datos.llaves[0];
  if (!llave) return null;
  return {
    nombreDueno: datos.dueno.nombre,
    nombreLlave: llave.nombre,
    periodo: llave.periodo,
    comparativa: calcularComparativaRemesa(llave.movimientosPeriodo, datos.saldoMicro),
    spread: resolverSpread(process.env.BELO_SPREAD_ILUSTRATIVO).spread,
  };
}

function ErrorPanel() {
  return (
    <main role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-5">
      <h2 className="text-base font-semibold text-red-900">No pudimos cargar tu panel</h2>
      <p className="mt-1 text-sm text-red-800">Es un fallo nuestro, no tuyo. Recarga la página en unos segundos.</p>
      <a
        href="/panel"
        className="mt-3 inline-block rounded-xl bg-red-900 px-4 py-2 text-sm font-medium text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-900"
      >
        Recargar
      </a>
    </main>
  );
}
