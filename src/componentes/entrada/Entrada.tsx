import Link from 'next/link';
import type { ReactNode } from 'react';
import { URL_REPOSITORIO } from '@/entrada/config';
import { ETIQUETA_PROTOTIPO, TEXTOS } from '@/entrada/textos';
import { Video } from './Video';

export type VarianteEntrada = 'normal' | 'vencido' | 'lleno';

/** Elige la variante a partir de la URL. Solo decide entre textos fijos: nada de la URL se pinta. */
export function varianteDe(params: { vencido?: string | string[]; lleno?: string | string[] }): VarianteEntrada {
  if (params.lleno === '1') return 'lleno';
  if (params.vencido === '1') return 'vencido';
  return 'normal';
}

function Numero({ n }: { n: number }) {
  return (
    <span
      aria-hidden="true"
      className="flex size-8 shrink-0 items-center justify-center rounded-full bg-teal-900 text-sm font-semibold text-white"
    >
      {n}
    </span>
  );
}

function Aviso({ children }: { children: ReactNode }) {
  return (
    <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
      {children}
    </div>
  );
}

/**
 * Contenido de la página de entrada. Estático: sin datos de ningún espacio.
 * El botón que crea el espacio llega como `botonProbar` (lo arma la página).
 */
export function Entrada({ variante, botonProbar }: { variante: VarianteEntrada; botonProbar: ReactNode }) {
  return (
    <div className="flex-1 bg-stone-100 text-stone-900">
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-10 px-4 py-8 sm:px-6 sm:py-12">
        <header className="flex flex-col gap-4">
          <p className="w-fit max-w-full rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-900 sm:text-sm">
            {ETIQUETA_PROTOTIPO}
          </p>
          <div className="flex items-center gap-2.5">
            <span aria-hidden="true" className="flex size-9 items-center justify-center rounded-xl bg-teal-900 text-teal-50">
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="8" cy="12" r="3.5" />
                <path d="M11.5 12H21M17 12v3M20 12v2" />
              </svg>
            </span>
            <h1 className="text-xl font-semibold tracking-tight">{TEXTOS.marca}</h1>
          </div>
          <p className="max-w-3xl text-balance text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
            {TEXTOS.frase}
          </p>
          <p className="max-w-2xl text-base leading-relaxed text-stone-700">{TEXTOS.paraQuien}</p>
        </header>

        <Video />

        {variante === 'lleno' ? (
          <section aria-label={TEXTOS.pruebaloTitulo} className="flex flex-col gap-2">
            <Aviso>
              <p className="font-medium">{TEXTOS.lleno}</p>
              <p className="mt-1">{TEXTOS.llenoDetalle}</p>
            </Aviso>
          </section>
        ) : (
          <section aria-labelledby="titulo-pruebalo" className="flex flex-col gap-5 rounded-2xl border border-stone-300 bg-white p-5 shadow-sm sm:p-8">
            <div className="flex flex-col gap-1">
              <h2 id="titulo-pruebalo" className="text-2xl font-semibold tracking-tight">
                {TEXTOS.pruebaloTitulo}
              </h2>
              <p className="text-stone-700">{TEXTOS.pruebaloIntro}</p>
            </div>
            {variante === 'vencido' ? <Aviso>{TEXTOS.vencido}</Aviso> : null}
            <ol className="flex flex-col gap-6">
              <li className="flex gap-4">
                <Numero n={1} />
                <div className="flex min-w-0 flex-1 flex-col gap-3">
                  <div>
                    <p className="font-medium">{TEXTOS.paso1}</p>
                    <p className="text-sm text-stone-700">{TEXTOS.paso1Detalle}</p>
                  </div>
                  {botonProbar}
                </div>
              </li>
              <li className="flex gap-4">
                <Numero n={2} />
                <div>
                  <p className="font-medium">{TEXTOS.paso2}</p>
                  <p className="text-sm text-stone-700">{TEXTOS.paso2Detalle}</p>
                </div>
              </li>
              <li className="flex gap-4">
                <Numero n={3} />
                <div className="flex min-w-0 flex-1 flex-col gap-3">
                  <div>
                    <p className="font-medium">{TEXTOS.paso3}</p>
                    <p className="text-sm text-stone-700">{TEXTOS.paso3Detalle}</p>
                  </div>
                  <Link
                    href="/demo/qr"
                    prefetch={false}
                    className="inline-flex min-h-11 w-fit items-center rounded-xl border border-teal-900 bg-white px-4 py-2 text-sm font-semibold text-teal-950 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
                  >
                    {TEXTOS.enlaceQr}
                  </Link>
                </div>
              </li>
            </ol>
          </section>
        )}

        <section aria-labelledby="titulo-real" className="flex flex-col gap-4">
          <h2 id="titulo-real" className="text-2xl font-semibold tracking-tight">
            {TEXTOS.realTitulo}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-teal-200 bg-teal-50 p-5">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-teal-900">{TEXTOS.realColumna}</h3>
              <ul className="mt-3 flex flex-col gap-2 text-sm text-stone-900">
                {TEXTOS.real.map((t) => (
                  <li key={t} className="flex gap-2">
                    <span aria-hidden="true" className="text-teal-800">
                      ✓
                    </span>
                    {t}
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-amber-900">{TEXTOS.simuladoColumna}</h3>
              <ul className="mt-3 flex flex-col gap-2 text-sm text-stone-900">
                {TEXTOS.simulado.map((t) => (
                  <li key={t} className="flex gap-2">
                    <span aria-hidden="true" className="text-amber-800">
                      ○
                    </span>
                    {t}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <footer className="flex flex-col gap-1 border-t border-stone-300 pt-6 text-sm text-stone-700">
          <p>{TEXTOS.pieAviso}</p>
          <a
            href={URL_REPOSITORIO}
            target="_blank"
            rel="noopener noreferrer"
            className="w-fit font-medium text-teal-900 underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          >
            {TEXTOS.pie}
          </a>
        </footer>
      </main>
    </div>
  );
}
