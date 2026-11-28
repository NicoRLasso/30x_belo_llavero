import type { ReactNode } from "react";
import type { ComparativaRemesa } from "@/comparativa/calculo";
import { etiquetaCosto, fuentesTarjeta, sinPagos, TEXTOS, textoPeriodo } from "@/comparativa/fuentes";
import { formatoCop, formatoUsdc } from "@/dominio/dinero";
import type { Periodo } from "@/dominio/tipos";

export interface DatosTarjetaRemesa {
  nombreDueno: string;
  nombreLlave: string;
  periodo: Periodo;
  comparativa: ComparativaRemesa;
  /** BELO_SPREAD_ILUSTRATIVO, en fracción (0,01 = 1%). */
  spread: number;
}

/** Cifra aproximada: redondeada a la centena y leída con "cerca de". */
function cercaDe(n: number): string {
  return `cerca de ${formatoCop(Math.round(n / 100) * 100)}`;
}

function Cifra({ etiqueta, valor, nota }: { etiqueta: ReactNode; valor: string; nota: ReactNode }) {
  return (
    <div className="border-t border-stone-200 pt-3">
      <dt className="text-sm text-stone-700">{etiqueta}</dt>
      <dd className="mt-1 text-xl font-semibold tabular-nums">{valor}</dd>
      <dd className="mt-1 text-xs text-stone-500">{nota}</dd>
    </div>
  );
}

/** Sin `datos` no pinta nada (el hueco de S-119 sigue siendo válido). */
export function TarjetaRemesa({ datos }: { datos?: DatosTarjetaRemesa | null }) {
  if (!datos) return null;
  const c = datos.comparativa;
  return (
    <section
      aria-labelledby="titulo-remesa"
      className="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm"
    >
      <h2 id="titulo-remesa" className="text-base font-semibold">
        {TEXTOS.titulo}
      </h2>
      <p className="mt-1 text-sm text-stone-600">{TEXTOS.subtitulo}</p>

      {c.cantidadPagos === 0 ? (
        <p className="mt-4 text-sm text-stone-800">{sinPagos(datos.periodo)}</p>
      ) : (
        <dl className="mt-4 flex flex-col gap-4">
          <Cifra
            etiqueta={
              <>
                <bdi>{datos.nombreLlave}</bdi>
                {` pagó ${textoPeriodo(datos.periodo)}`}
              </>
            }
            valor={formatoCop(c.pagadoCop)}
            nota={TEXTOS.notaPagado}
          />
          <div className="rounded-2xl bg-teal-900 p-4 text-teal-50">
            <dt className="text-sm text-teal-100">{TEXTOS.etiquetaSaldo}</dt>
            <dd className="mt-1 text-3xl font-semibold tabular-nums">{formatoUsdc(c.siguenEnDolaresMicro)}</dd>
            <dd className="mt-1 text-xs text-teal-200">
              {TEXTOS.notaSaldo} <bdi>{datos.nombreDueno}</bdi>.
            </dd>
          </div>
          <Cifra
            etiqueta={etiquetaCosto(datos.spread)}
            valor={cercaDe(c.costoLlaveroCop)}
            nota={TEXTOS.notaCosto}
          />
        </dl>
      )}

      {c.cantidadPagos === 0 ? null : (
        <p className="mt-4 text-xs text-stone-600">{`${TEXTOS.referenciaInicio} ${cercaDe(c.costoRemesaCop)}.`}</p>
      )}

      <div className="mt-5 border-t border-stone-200 pt-3">
        <p className="text-xs font-medium text-stone-600">{TEXTOS.fuentesTitulo}</p>
        <ul className="mt-2 flex flex-col gap-2 text-xs text-stone-600">
          {fuentesTarjeta().map((f) => (
            <li key={f.enlace}>
              {f.texto} <span className="text-stone-500">Fuente: </span>
              <a
                href={f.enlace}
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-2 hover:text-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
              >
                {f.fuente}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
