import Link from "next/link";
import { formatoCop } from "@/dominio/dinero";
import type { LlavePanel } from "@/datos/panel";

const ESTADOS = {
  invitada: { texto: "Invitada", clase: "bg-sky-100 text-sky-900" },
  activa: { texto: "Activa", clase: "bg-emerald-100 text-emerald-900" },
  congelada: { texto: "Congelada", clase: "bg-slate-200 text-slate-800" },
} as const satisfies Record<LlavePanel["estado"], { texto: string; clase: string }>;

function mayuscula(texto: string): string {
  return texto.charAt(0).toLocaleUpperCase("es-CO") + texto.slice(1);
}

function Llave({ llave }: { llave: LlavePanel }) {
  const estado = ESTADOS[llave.estado];
  const porcentaje = Math.min(100, Math.max(0, Math.round((llave.gastadoCop / llave.cupoCop) * 100)));
  const cerca = porcentaje >= 85;
  const periodo = llave.periodo === "semanal" ? "esta semana" : "este mes";
  const uso = `${formatoCop(llave.gastadoCop)} de ${formatoCop(llave.cupoCop)} ${periodo}`;
  return (
    <li>
      <Link
        href={`/panel/llaves/${llave.id}`}
        className="block rounded-2xl border border-stone-200 bg-white p-4 shadow-sm transition-colors hover:border-teal-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
      >
        <div className="flex items-start justify-between gap-3">
          <p className="min-w-0 text-base">
            <bdi className="font-semibold">{llave.nombre}</bdi>
            <span className="text-stone-600">
              {" · "}
              <bdi>{mayuscula(llave.relacion)}</bdi>
              {" · "}
              <bdi>{llave.ciudad}</bdi>
            </span>
          </p>
          <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${estado.clase}`}>
            {estado.texto}
          </span>
        </div>
        <div
          role="progressbar"
          aria-label={`Gasto de ${llave.nombre}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={porcentaje}
          aria-valuetext={uso}
          className="mt-3 h-2 overflow-hidden rounded-full bg-stone-200"
        >
          <div
            className={`h-full rounded-full ${cerca ? "bg-amber-500" : "bg-teal-700"}`}
            style={{ width: `${porcentaje}%` }}
          />
        </div>
        <p className="mt-2 text-sm tabular-nums text-stone-800">{uso}</p>
        {llave.notaEstado ? <p className="mt-1 text-sm text-stone-500">
            <bdi>{llave.notaEstado}</bdi>
          </p> : null}
      </Link>
    </li>
  );
}

export function ListaLlaves({ llaves }: { llaves: LlavePanel[] }) {
  return (
    <section aria-labelledby="titulo-llaves" className="flex flex-col gap-3">
      <h2 id="titulo-llaves" className="text-base font-semibold">
        Tus llaves
      </h2>
      {llaves.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-stone-300 p-4 text-sm text-stone-600">
          Todavía no tienes llaves. Cuando crees una, aparecerá aquí con su cupo y su estado.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {llaves.map((l) => (
            <Llave key={l.id} llave={l} />
          ))}
        </ul>
      )}
    </section>
  );
}
