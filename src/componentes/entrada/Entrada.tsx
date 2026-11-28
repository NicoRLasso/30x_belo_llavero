import Link from 'next/link';
import type { ReactNode } from 'react';
import { URL_REPOSITORIO } from '@/entrada/config';
import { ETIQUETA_PROTOTIPO, TEXTOS } from '@/entrada/textos';
import { Escena } from './escena/Escena';

export type VarianteEntrada = 'normal' | 'vencido' | 'lleno';

/** Elige la variante a partir de la URL. Solo decide entre textos fijos: nada de la URL se pinta. */
export function varianteDe(params: { vencido?: string | string[]; lleno?: string | string[] }): VarianteEntrada {
  if (params.lleno === '1') return 'lleno';
  if (params.vencido === '1') return 'vencido';
  return 'normal';
}

const FOCO = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca-600';
const TARJETA = 'rounded-[1.5rem] border border-marca-100 bg-white p-6 shadow-suave sm:p-8';

function Icono({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-7"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

function Paso({ n, icono, children }: { n: number; icono: ReactNode; children: ReactNode }) {
  return (
    <li className={`flex flex-col gap-5 ${TARJETA}`}>
      <div className="flex items-center justify-between">
        <span aria-hidden="true" className="text-5xl font-bold leading-none tracking-tight text-marca-600">
          {n}
        </span>
        <span aria-hidden="true" className="flex size-12 items-center justify-center rounded-2xl bg-marca-100 text-marca-800">
          {icono}
        </span>
      </div>
      <div className="flex flex-1 flex-col justify-between gap-5">{children}</div>
    </li>
  );
}

function Aviso({ children }: { children: ReactNode }) {
  return (
    <div role="status" className="rounded-2xl bg-aviso-claro-fondo px-4 py-3 text-sm text-aviso-claro-texto">
      {children}
    </div>
  );
}

/**
 * Contenido de la página de entrada (tema claro fijo, no depende del modo del sistema). Estático: sin datos de ningún espacio.
 * El botón que crea el espacio llega como `botonProbar` (lo arma la página) y vive en la portada.
 */
export function Entrada({ variante, botonProbar }: { variante: VarianteEntrada; botonProbar: ReactNode }) {
  const lleno = variante === 'lleno';
  return (
    <div className="flex-1 bg-white font-marca text-marca-950">
      <main>
        <header className="relative isolate overflow-hidden rounded-b-[2rem] bg-linear-to-b from-marca-50 to-marca-100 sm:rounded-b-[3.5rem]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 -top-32 -z-10 size-[30rem] rounded-full bg-marca-300/30 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-40 -left-24 -z-10 size-[26rem] rounded-full bg-marca-200/50 blur-3xl"
          />
          <div className="mx-auto grid w-full max-w-6xl gap-x-12 gap-y-7 px-4 pb-14 pt-8 sm:px-6 sm:pb-20 sm:pt-12 lg:grid-cols-[0.85fr_1.15fr] lg:gap-y-6 lg:pb-14 lg:pt-12">
            <div className="flex min-w-0 flex-col items-start gap-5 lg:col-start-1 lg:row-start-1">
              <p className="max-w-full rounded-2xl bg-aviso-claro-fondo px-3 py-1.5 text-xs font-medium leading-snug text-aviso-claro-texto sm:text-sm">
                {ETIQUETA_PROTOTIPO}
              </p>
              <h1 className="text-sm font-semibold uppercase tracking-widest text-marca-800">{TEXTOS.marca}</h1>
              <p className="text-balance text-[2rem] font-bold leading-[1.1] tracking-tight text-marca-950 sm:text-5xl">
                {TEXTOS.frase}
              </p>
              <p className="max-w-xl text-lg leading-7 text-tinta-suave">{TEXTOS.paraQuien}</p>
            </div>

            <div className="flex min-w-0 flex-col items-start gap-4 lg:col-start-1 lg:row-start-2">
              {lleno ? (
                <Aviso>
                  <p className="font-medium">{TEXTOS.lleno}</p>
                </Aviso>
              ) : (
                <>
                  {variante === 'vencido' ? <Aviso>{TEXTOS.vencido}</Aviso> : null}
                  <div className="flex w-full flex-col items-stretch gap-3 sm:w-auto sm:flex-row sm:items-start sm:gap-5">
                    {botonProbar}
                    <a
                      href="#pruebalo"
                      className={`inline-flex min-h-12 w-fit items-center justify-center gap-2 self-center rounded-full px-4 sm:self-auto text-base font-semibold text-marca-800 hover:bg-white/70 ${FOCO}`}
                    >
                      {TEXTOS.enlaceComoFunciona}
                      <Icono>
                        <path d="M12 5v14M6 13l6 6 6-6" />
                      </Icono>
                    </a>
                  </div>
                </>
              )}
            </div>

            <div className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-center">
              <div className="xl:w-[120%]">
                <Escena />
              </div>
            </div>

            <div className="flex min-w-0 flex-col items-start gap-4 lg:col-span-2 lg:col-start-1 lg:row-start-3 lg:grid lg:grid-cols-2 lg:items-start lg:gap-12">
              <p className="max-w-xl border-l-4 border-marca-600 pl-4 text-lg font-medium leading-7 text-marca-950">
                {TEXTOS.intencion}
              </p>
              <p className="max-w-xl text-base leading-6 text-tinta-suave">{TEXTOS.ia}</p>
            </div>
          </div>
        </header>

        {lleno ? null : (
          <section id="pruebalo" aria-labelledby="titulo-pruebalo" className="scroll-mt-6 px-4 py-16 sm:px-6 sm:py-24">
            <div className="mx-auto flex max-w-6xl flex-col gap-10">
              <div className="flex flex-col gap-3">
                <h2 id="titulo-pruebalo" className="text-3xl font-bold tracking-tight text-marca-950 sm:text-4xl">
                  {TEXTOS.pruebaloTitulo}
                </h2>
                <p className="max-w-prose text-balance text-lg text-tinta-suave">{TEXTOS.pruebaloIntro}</p>
              </div>
              <ol className="grid gap-5 lg:grid-cols-3 lg:gap-8">
                <Paso
                  n={1}
                  icono={
                    <Icono>
                      <rect x="3" y="4" width="18" height="14" rx="2.5" />
                      <path d="M8 21h8M12 18v3" />
                    </Icono>
                  }
                >
                  <div>
                    <p className="text-lg font-semibold">{TEXTOS.paso1}</p>
                    <p className="mt-2 text-base text-tinta-suave">{TEXTOS.paso1Detalle}</p>
                  </div>
                </Paso>
                <Paso
                  n={2}
                  icono={
                    <Icono>
                      <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.6A8 8 0 1 1 21 12Z" />
                    </Icono>
                  }
                >
                  <div>
                    <p className="text-lg font-semibold">{TEXTOS.paso2}</p>
                    <p className="mt-2 text-base text-tinta-suave">{TEXTOS.paso2Detalle}</p>
                  </div>
                </Paso>
                <Paso
                  n={3}
                  icono={
                    <Icono>
                      <path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M8 12h8" />
                    </Icono>
                  }
                >
                  <div>
                    <p className="text-lg font-semibold">{TEXTOS.paso3}</p>
                    <p className="mt-2 text-base text-tinta-suave">{TEXTOS.paso3Detalle}</p>
                  </div>
                  <Link
                    href="/demo/qr"
                    prefetch={false}
                    className={`inline-flex min-h-12 w-fit items-center rounded-full border border-marca-600 px-6 text-base font-semibold text-marca-800 hover:bg-marca-50 ${FOCO}`}
                  >
                    {TEXTOS.enlaceQr}
                  </Link>
                </Paso>
              </ol>
            </div>
          </section>
        )}

        <section aria-labelledby="titulo-real" className="bg-marca-50 px-4 py-16 sm:px-6 sm:py-24">
          <div className="mx-auto flex max-w-6xl flex-col gap-10">
            <h2 id="titulo-real" className="text-3xl font-bold tracking-tight text-marca-950 sm:text-4xl">
              {TEXTOS.realTitulo}
            </h2>
            <div className="grid gap-5 md:grid-cols-2 lg:gap-8">
              <div className={TARJETA}>
                <h3 className="flex items-center gap-3 text-lg font-bold text-ok">
                  <span aria-hidden="true" className="flex size-8 items-center justify-center rounded-full bg-menta text-marca-950">
                    <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="m5 12.5 4.5 4.5L19 7.5" />
                    </svg>
                  </span>
                  {TEXTOS.realColumna}
                </h3>
                <ul className="mt-6 flex flex-col gap-4 text-base leading-6 text-marca-950">
                  {TEXTOS.real.map((t) => (
                    <li key={t} className="flex gap-3">
                      <span aria-hidden="true" className="mt-2 size-2 shrink-0 rounded-full bg-ok" />
                      {t}
                    </li>
                  ))}
                </ul>
              </div>
              <div className={TARJETA}>
                <h3 className="flex items-center gap-3 text-lg font-bold text-ambar">
                  <span aria-hidden="true" className="flex size-8 items-center justify-center rounded-full bg-aviso-claro-fondo text-ambar">
                    <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="12" cy="12" r="6.5" />
                    </svg>
                  </span>
                  {TEXTOS.simuladoColumna}
                </h3>
                <ul className="mt-6 flex flex-col gap-4 text-base leading-6 text-marca-950">
                  {TEXTOS.simulado.map((t) => (
                    <li key={t} className="flex gap-3">
                      <span aria-hidden="true" className="mt-2 size-2 shrink-0 rounded-full border-2 border-ambar" />
                      {t}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="px-4 pb-16 pt-12 sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 text-sm text-tinta-suave">
          <p>{TEXTOS.pieAviso}</p>
          <a
            href={URL_REPOSITORIO}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex min-h-11 w-fit items-center font-semibold text-marca-800 underline underline-offset-2 ${FOCO}`}
          >
            {TEXTOS.pie}
          </a>
        </div>
      </footer>
    </div>
  );
}
