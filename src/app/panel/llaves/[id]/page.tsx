/**
 * Pantalla de una llave (S-120). Server Component: `exigirDueno()` primero y
 * lectura por RLS con la sesión del visitante. Una llave ajena o inexistente
 * es un 404 idéntico. Las escrituras van por las rutas `/api/panel/llaves/[id]/*`.
 */
import Link from "next/link";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { crearClienteSesion, exigirDueno, NoAutorizado } from "@/auth/servidor";
import { BotonCongelar } from "@/componentes/panel/BotonCongelar";
import { FormReglas } from "@/componentes/panel/FormReglas";
import { Invitacion } from "@/componentes/panel/Invitacion";
import { formatoCop } from "@/dominio/dinero";
import { inicioPeriodo } from "@/dominio/periodo";
import type { Categoria, Periodo } from "@/dominio/tipos";
import { CATEGORIAS_EDITABLES } from "@/panel/esquema-reglas";

export const dynamic = "force-dynamic";

const ESTADOS = {
  invitada: { texto: "Invitada", clase: "bg-sky-100 text-sky-900" },
  activa: { texto: "Activa", clase: "bg-emerald-100 text-emerald-900" },
  congelada: { texto: "Congelada", clase: "bg-slate-200 text-slate-800" },
} as const;

function mayuscula(texto: string): string {
  return texto.charAt(0).toLocaleUpperCase("es-CO") + texto.slice(1);
}

export default async function PaginaLlave({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  let duenoId: string;
  try {
    ({ duenoId } = await exigirDueno());
  } catch (e) {
    if (e instanceof NoAutorizado) {
      const conSesion = (await cookies()).getAll().some((c) => c.name.startsWith("sb-"));
      redirect(conSesion ? "/?vencido=1" : "/");
    }
    return <ErrorLlave />;
  }
  if (!z.uuid().safeParse(id).success) notFound();

  let llave;
  let gastadoCop = 0;
  try {
    const cliente = await crearClienteSesion();
    const { data, error } = await cliente
      .from("llaves")
      .select("id, nombre, relacion, ciudad, estado, periodo, cupo_cop, tope_pago_cop, categorias, max_pagos_dia, telegram_chat_id")
      .eq("id", id)
      .eq("dueno_id", duenoId)
      .maybeSingle();
    if (error) throw new Error("lectura rechazada");
    llave = data;
    if (llave) {
      const desde = inicioPeriodo(llave.periodo, new Date());
      const movs = await cliente
        .from("movimientos")
        .select("monto_cop")
        .eq("dueno_id", duenoId)
        .eq("llave_id", llave.id)
        .gte("creado_en", desde.toISOString());
      if (movs.error) throw new Error("lectura rechazada");
      gastadoCop = (movs.data ?? []).reduce((s, m) => s + m.monto_cop, 0);
    }
  } catch {
    console.error("[panel] No se pudo leer la llave.");
    return <ErrorLlave />;
  }
  if (!llave) notFound();

  const estado = ESTADOS[llave.estado];
  const periodo: Periodo = llave.periodo;
  const editables: readonly string[] = CATEGORIAS_EDITABLES;
  const categorias: Categoria[] = llave.categorias.filter((c) => editables.includes(c));

  return (
    <main className="flex flex-col gap-5">
      <Link
        href="/panel"
        className="w-fit rounded-lg text-sm font-medium text-teal-900 underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
      >
        ← Volver al panel
      </Link>

      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-2xl font-semibold tracking-tight">
            <bdi>{llave.nombre}</bdi>
          </h2>
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${estado.clase}`}>{estado.texto}</span>
        </div>
        <p className="text-sm text-stone-600">
          <bdi>{mayuscula(llave.relacion)}</bdi>
          {" · "}
          <bdi>{llave.ciudad}</bdi>
        </p>
        <p className="text-sm tabular-nums text-stone-800">
          {`${formatoCop(gastadoCop)} de ${formatoCop(llave.cupo_cop)} ${periodo === "semanal" ? "esta semana" : "este mes"}`}
        </p>
      </header>

      <BotonCongelar
        llaveId={llave.id}
        nombre={llave.nombre}
        estado={llave.estado}
        tieneChat={llave.telegram_chat_id !== null}
      />

      <Invitacion llaveId={llave.id} nombre={llave.nombre} tieneChat={llave.telegram_chat_id !== null} />

      <FormReglas
        llaveId={llave.id}
        nombre={llave.nombre}
        inicial={{
          periodo,
          cupoCop: llave.cupo_cop,
          topePagoCop: llave.tope_pago_cop,
          categorias,
          maxPagosDia: llave.max_pagos_dia,
        }}
      />
    </main>
  );
}

function ErrorLlave() {
  return (
    <main role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-5">
      <h2 className="text-base font-semibold text-red-900">No pudimos cargar esta llave</h2>
      <p className="mt-1 text-sm text-red-800">Es un fallo nuestro, no tuyo. Recarga la página en unos segundos.</p>
      <Link
        href="/panel"
        className="mt-3 inline-block rounded-xl bg-red-900 px-4 py-2 text-sm font-medium text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-900"
      >
        Volver al panel
      </Link>
    </main>
  );
}
