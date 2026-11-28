import Link from 'next/link';
import type { ReactNode } from 'react';
import { URL_REPOSITORIO } from '@/entrada/config';
import { ETIQUETA_PROTOTIPO, TEXTOS } from '@/entrada/textos';
import { Escena } from './escena/Escena';
import { Video } from './Video';

export type VarianteEntrada = 'normal' | 'vencido' | 'lleno';

/** Elige la variante a partir de la URL. Solo decide entre textos fijos: nada de la URL se pinta. */
export function varianteDe(params: { vencido?: string | string[]; lleno?: string | string[] }): VarianteEntrada {
  if (params.lleno === '1') return 'lleno';
  if (params.vencido === '1') return 'vencido';
  return 'normal';
}

const FOCO = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-menta';

function Numero({ n }: { n: number }) {
  return (
    <span
      aria-hidden="true"
      className="flex size-8 shrink-0 items-center justify-center rounded-full bg-titular text-sm font-bold text-black"
    >
      {n}
    </span>
  );
}

function Aviso({ children }: { children: ReactNode }) {
  return (
    <div role="status" className="rounded-2xl bg-aviso-fondo px-4 py-3 text-sm text-aviso-texto">
      {children}
    </div>
  );
}

/**
 * Contenido de la página de entrada. Estático: sin datos de ningún espacio.
 * El botón que crea el espacio llega como `botonProbar` (lo arma la página).
 */
export function Entrada({ variante, botonProbar }: { variante: VarianteEntrada; botonProbar: ReactNode }) {
  const lleno = variante === 'lleno';
  return (
    <div className="flex-1 bg-noche font-marca text-texto">
      <main className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-12 px-4 py-8 sm:px-6 sm:py-12 lg:grid-cols-2 lg:gap-x-14 lg:gap-y-24 lg:py-16">
        <header className="min-w-0 lg:col-start-1 lg:row-start-1">
          <div className="flex flex-col items-start gap-5 sm:gap-6">
            <p className="max-w-full rounded-2xl bg-aviso-fondo px-3 py-1.5 text-xs font-medium leading-snug text-aviso-texto sm:text-sm">
              {ETIQUETA_PROTOTIPO}
            </p>
            <div className="flex flex-col gap-4">
              <h1 className="text-sm font-semibold uppercase tracking-wide text-titular">{TEXTOS.marca}</h1>
              <p className="text-balance text-3xl font-bold leading-[1.1] tracking-tight text-titular sm:text-5xl">
                {TEXTOS.frase}
              </p>
            </div>
            <p className="max-w-xl text-lg leading-7 text-texto">{TEXTOS.paraQuien}</p>
            <p className="max-w-xl border-l-4 border-violeta pl-4 text-lg font-medium leading-7 text-titular">
              {TEXTOS.intencion}
            </p>
            <p className="max-w-xl text-sm leading-6 text-texto-suave">{TEXTOS.ia}</p>
            <a
              href={lleno ? '#video' : '#pruebalo'}
              className={`inline-flex min-h-12 items-center gap-2 rounded-full border border-white/30 px-6 text-base font-semibold text-titular hover:bg-white/10 ${FOCO}`}
            >
              {lleno ? TEXTOS.enlaceVideo : TEXTOS.enlacePruebalo}
              <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 5v14M6 13l6 6 6-6" />
              </svg>
            </a>
          </div>
        </header>

        {lleno ? (
          <section id="pruebalo" aria-label={TEXTOS.pruebaloTitulo} className="flex scroll-mt-6 flex-col gap-2 lg:col-span-2">
            <Aviso>
              <p className="font-medium">{TEXTOS.lleno}</p>
              <p className="mt-1">{TEXTOS.llenoDetalle}</p>
            </Aviso>
          </section>
        ) : (
          <section
            id="pruebalo"
            aria-labelledby="titulo-pruebalo"
            className="flex scroll-mt-6 flex-col gap-8 rounded-tarjeta bg-violeta p-5 text-white sm:p-10 lg:col-span-2"
          >
            <div className="flex flex-col gap-2">
              <h2 id="titulo-pruebalo" className="text-3xl font-bold tracking-tight sm:text-4xl">
                {TEXTOS.pruebaloTitulo}
              </h2>
              <p className="max-w-prose text-balance text-base text-marca-100 sm:text-lg">{TEXTOS.pruebaloIntro}</p>
            </div>
            {variante === 'vencido' ? <Aviso>{TEXTOS.vencido}</Aviso> : null}
            <ol className="grid gap-4 lg:grid-cols-3 lg:gap-6">
              <li className="flex gap-4 rounded-2xl bg-marca-950/60 p-5">
                <Numero n={1} />
                <div className="flex min-w-0 flex-1 flex-col justify-between gap-4">
                  <div>
                    <p className="font-semibold">{TEXTOS.paso1}</p>
                    <p className="mt-1 text-sm text-marca-100">{TEXTOS.paso1Detalle}</p>
                  </div>
                  {botonProbar}
                </div>
              </li>
              <li className="flex gap-4 rounded-2xl bg-marca-950/60 p-5">
                <Numero n={2} />
                <div>
                  <p className="font-semibold">{TEXTOS.paso2}</p>
                  <p className="mt-1 text-sm text-marca-100">{TEXTOS.paso2Detalle}</p>
                </div>
              </li>
              <li className="flex gap-4 rounded-2xl bg-marca-950/60 p-5">
                <Numero n={3} />
                <div className="flex min-w-0 flex-1 flex-col justify-between gap-4">
                  <div>
                    <p className="font-semibold">{TEXTOS.paso3}</p>
                    <p className="mt-1 text-sm text-marca-100">{TEXTOS.paso3Detalle}</p>
                  </div>
                  <Link
                    href="/demo/qr"
                    prefetch={false}
                    className={`inline-flex min-h-12 w-fit items-center rounded-full border border-white/60 lg:mb-7 px-6 text-sm font-semibold text-white hover:bg-white/10 ${FOCO}`}
                  >
                    {TEXTOS.enlaceQr}
                  </Link>
                </div>
              </li>
            </ol>
          </section>
        )}

        <div className="min-w-0 lg:col-start-2 lg:row-start-1 lg:self-center">
          <Escena />
        </div>

        <div id="video" className="scroll-mt-6 lg:col-span-2">
          <Video />
        </div>

        <section aria-labelledby="titulo-real" className="flex flex-col gap-6 lg:col-span-2">
          <h2 id="titulo-real" className="text-3xl font-bold tracking-tight text-titular sm:text-4xl">
            {TEXTOS.realTitulo}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-tarjeta bg-carbon p-6 sm:p-8">
              <h3 className="text-sm font-bold uppercase tracking-wider text-titular">{TEXTOS.realColumna}</h3>
              <ul className="mt-4 flex flex-col gap-3 text-base text-texto">
                {TEXTOS.real.map((t) => (
                  <li key={t} className="flex gap-3">
                    <span aria-hidden="true" className="text-menta">
                      ✓
                    </span>
                    {t}
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-tarjeta bg-carbon p-6 sm:p-8">
              <h3 className="text-sm font-bold uppercase tracking-wider text-aviso-texto">{TEXTOS.simuladoColumna}</h3>
              <ul className="mt-4 flex flex-col gap-3 text-base text-texto">
                {TEXTOS.simulado.map((t) => (
                  <li key={t} className="flex gap-3">
                    <span aria-hidden="true" className="text-aviso-texto">
                      ○
                    </span>
                    {t}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <footer className="flex flex-col gap-2 border-t border-white/10 pb-10 pt-6 text-sm text-texto-suave lg:col-span-2">
          <p>{TEXTOS.pieAviso}</p>
          <a
            href={URL_REPOSITORIO}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex min-h-11 w-fit items-center font-medium text-texto underline underline-offset-2 ${FOCO}`}
          >
            {TEXTOS.pie}
          </a>
        </footer>
      </main>
    </div>
  );
}
