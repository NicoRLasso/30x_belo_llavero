import Link from 'next/link';
import type { ReactNode } from 'react';
import { URL_REPOSITORIO } from '@/entrada/config';
import { TEXTOS } from '@/entrada/textos';
import { EscenaHistoria } from './escena/EscenaHistoria';

export type VarianteEntrada = 'normal' | 'vencido' | 'lleno';

/** Elige la variante a partir de la URL. Solo decide entre textos fijos: nada de la URL se pinta. */
export function varianteDe(params: { vencido?: string | string[]; lleno?: string | string[] }): VarianteEntrada {
  if (params.lleno === '1') return 'lleno';
  if (params.vencido === '1') return 'vencido';
  return 'normal';
}

/** Foco visible: anillo violeta sobre claro y menta sobre negro. */
const FOCO_CLARO = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca-600';
const FOCO_NEGRO = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-menta';
const TARJETA_CLARA = 'rounded-[1.5rem] border border-marca-100 bg-white p-6 shadow-suave sm:p-8';

function Icono({ children, className = 'size-7' }: { children: ReactNode; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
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

const ICONOS_IDEAS: ReactNode[] = [
  <path key="a" d="M12 3v18M4 8h16M6 21h12M7 8l-3 6a3 3 0 0 0 6 0L7 8ZM17 8l-3 6a3 3 0 0 0 6 0l-3-6Z" />,
  <path key="c" d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M8 12h8" />,
  <path key="d" d="M12 3 5 6v5.5c0 4.4 2.9 8.2 7 9.5 4.1-1.3 7-5.1 7-9.5V6l-7-3ZM9 12l2.2 2.2L15 10.5" />,
  <path key="b" d="M16 20v-1.5a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4V20M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM20 20v-1.5a4 4 0 0 0-3-3.9M15.5 4.2a3.5 3.5 0 0 1 0 6.6" />,
];

function Aviso({ children }: { children: ReactNode }) {
  return (
    <div role="status" className="rounded-2xl bg-aviso-claro-fondo px-4 py-3 text-sm text-aviso-claro-texto">
      {children}
    </div>
  );
}

function Paso({ n, icono, children }: { n: number; icono: ReactNode; children: ReactNode }) {
  return (
    <li className={`flex flex-col gap-5 ${TARJETA_CLARA}`}>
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

/**
 * Contenido de la página de entrada. Tema fijo, no depende del modo del sistema: portada en degradado
 * blanco a violeta, secciones blancas y bloques negros de Belo. Estático: sin datos de ningún espacio.
 * El botón que crea el espacio llega como `botonProbar` (lo arma la página) y vive en la portada.
 */
export function Entrada({ variante, botonProbar }: { variante: VarianteEntrada; botonProbar: ReactNode }) {
  const lleno = variante === 'lleno';
  return (
    <div className="flex-1 bg-white font-marca text-noche">
      <main>
        <header className="relative isolate overflow-hidden rounded-b-[2rem] bg-white sm:rounded-b-[3.5rem]">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 [-webkit-mask-image:linear-gradient(to_bottom,black_55%,transparent_100%)] [mask-image:linear-gradient(to_bottom,black_55%,transparent_100%)]">
            <div className="absolute -right-32 top-[44%] size-[28rem] rounded-full bg-violeta/40 blur-3xl lg:right-[3%] lg:-top-20 lg:size-[40rem] lg:bg-violeta/30" />
            <div className="absolute -left-40 top-[66%] size-[24rem] rounded-full bg-marca-400/50 blur-3xl lg:left-[34%] lg:top-[52%] lg:size-[34rem]" />
            <div className="absolute right-0 top-[78%] size-64 rounded-full bg-menta/25 blur-3xl lg:right-[6%] lg:top-[62%] lg:size-80" />
          </div>
          <div className="mx-auto grid w-full max-w-7xl gap-x-12 gap-y-7 px-4 pb-14 pt-10 sm:px-6 sm:pb-20 sm:pt-12 lg:grid-cols-[0.78fr_1.22fr] lg:gap-y-6 lg:pb-14 lg:pt-12">
            <div className="flex min-w-0 flex-col items-start gap-5 lg:col-start-1 lg:row-start-1">
              <h1 className="text-sm font-semibold uppercase tracking-widest text-marca-800">{TEXTOS.marca}</h1>
              <p className="text-balance text-[2rem] font-bold leading-[1.1] tracking-tight text-noche sm:text-5xl lg:text-[2.75rem] xl:text-5xl">
                {TEXTOS.frase}
              </p>
              <p className="max-w-xl text-lg leading-7 text-marca-950">{TEXTOS.paraQuien}</p>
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
                      href="#como-funciona"
                      className={`inline-flex min-h-12 w-fit items-center justify-center gap-2 self-center rounded-full px-4 text-base font-semibold text-noche hover:bg-white/70 sm:self-auto ${FOCO_CLARO}`}
                    >
                      {TEXTOS.enlaceComoFunciona}
                      <Icono className="size-5">
                        <path d="M12 5v14M6 13l6 6 6-6" />
                      </Icono>
                    </a>
                  </div>
                </>
              )}
            </div>

            <div className="min-w-0 lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:self-center">
              <EscenaHistoria />
            </div>

            <div className="flex min-w-0 flex-col items-start gap-4 lg:col-start-1 lg:row-start-3">
              <p className="max-w-xl border-l-4 border-violeta pl-4 text-lg font-medium leading-7 text-noche">
                {TEXTOS.intencion}
              </p>
              <p className="max-w-xl text-base leading-6 text-marca-950">{TEXTOS.ia}</p>
            </div>
          </div>
        </header>

        <section
          id="como-funciona"
          aria-labelledby="titulo-llave"
          className="mt-4 scroll-mt-6 rounded-t-[2.5rem] bg-noche px-4 py-16 text-texto sm:mt-6 sm:rounded-t-[4rem] sm:px-6 sm:py-24"
        >
          <div className="mx-auto flex max-w-6xl flex-col gap-10">
            <div className="flex flex-col gap-3">
              <span aria-hidden="true" className="h-1 w-12 rounded-full bg-menta" />
              <h2 id="titulo-llave" className="text-3xl font-bold tracking-tight text-titular sm:text-4xl">
                {TEXTOS.llaveTitulo}
              </h2>
              <p className="max-w-prose text-balance text-lg text-texto">{TEXTOS.llaveIntro}</p>
            </div>
            <ul className="grid gap-5 sm:grid-cols-2 lg:gap-8">
              {TEXTOS.llaveIdeas.map((idea, i) => (
                <li key={idea.titulo} className="flex gap-5 rounded-[1.5rem] border border-white/10 bg-carbon p-6 sm:p-8">
                  <span aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-violeta text-white">
                    <Icono>{ICONOS_IDEAS[i]}</Icono>
                  </span>
                  <div>
                    <h3 className="text-lg font-semibold leading-snug text-titular">{idea.titulo}</h3>
                    <p className="mt-2 text-base leading-6 text-texto-suave">{idea.texto}</p>
                  </div>
                </li>
              ))}
            </ul>
            <div className="flex flex-col gap-5 border-t border-white/10 pt-8">
              <h3 className="text-xl font-semibold text-titular">{TEXTOS.paraQuienTitulo}</h3>
              <ul className="grid gap-5 md:grid-cols-3 md:gap-8">
                {TEXTOS.paraQuienCasos.map((c) => (
                  <li key={c} className="flex gap-3 text-base leading-6 text-texto-suave">
                    <span aria-hidden="true" className="mt-2 size-2 shrink-0 rounded-full bg-menta" />
                    {c}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {lleno ? null : (
          <section id="pruebalo" aria-labelledby="titulo-pruebalo" className="scroll-mt-6 bg-white px-4 py-16 text-noche sm:px-6 sm:py-24">
            <div className="mx-auto flex max-w-6xl flex-col gap-10">
              <div className="flex flex-col gap-3">
                <h2 id="titulo-pruebalo" className="text-3xl font-bold tracking-tight text-noche sm:text-4xl">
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
                    <p className="text-lg font-semibold text-noche">{TEXTOS.paso1}</p>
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
                    <p className="text-lg font-semibold text-noche">{TEXTOS.paso2}</p>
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
                    <p className="text-lg font-semibold text-noche">{TEXTOS.paso3}</p>
                    <p className="mt-2 text-base text-tinta-suave">{TEXTOS.paso3Detalle}</p>
                  </div>
                  <Link
                    href="/demo/qr"
                    prefetch={false}
                    className={`inline-flex min-h-12 w-fit items-center rounded-full border border-noche px-6 text-base font-semibold text-noche hover:bg-marca-50 ${FOCO_CLARO}`}
                  >
                    {TEXTOS.enlaceQr}
                  </Link>
                </Paso>
              </ol>
            </div>
          </section>
        )}

        <section aria-labelledby="titulo-construido" className="bg-marca-50 px-4 py-16 sm:px-6 sm:py-24">
          <div className="mx-auto flex max-w-6xl flex-col gap-10">
            <div className="flex flex-col gap-3">
              <h2 id="titulo-construido" className="text-3xl font-bold tracking-tight text-noche sm:text-4xl">
                {TEXTOS.construidoTitulo}
              </h2>
              <p className="max-w-prose text-balance text-lg text-tinta-suave">{TEXTOS.construidoIntro}</p>
            </div>
            <ul className="grid items-start gap-x-10 gap-y-6 md:grid-cols-2">
              {TEXTOS.construido.map((t) => (
                <li key={t} className="flex gap-4 text-base leading-6 text-noche md:[&:last-child:nth-child(odd)]:col-span-2">
                  <span aria-hidden="true" className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-menta text-noche">
                    <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                      <path d="m5 12.5 4.5 4.5L19 7.5" />
                    </svg>
                  </span>
                  {t}
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>

      <footer className="bg-noche px-4 pb-14 pt-12 sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 text-sm text-texto-suave">
          <p className="max-w-3xl leading-6">{TEXTOS.pieAviso}</p>
          <a
            href={URL_REPOSITORIO}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex min-h-11 w-fit items-center font-semibold text-titular underline underline-offset-2 ${FOCO_NEGRO}`}
          >
            {TEXTOS.pie}
          </a>
        </div>
      </footer>
    </div>
  );
}
