import { TEXTOS } from '@/entrada/textos';

function Celular() {
  return (
    <svg viewBox="0 0 24 24" className="size-9 sm:size-12" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="7" y="2.5" width="10" height="19" rx="2.2" />
      <path d="M10.5 18.5h3" />
    </svg>
  );
}

function Tienda() {
  return (
    <svg viewBox="0 0 24 24" className="size-9 sm:size-12" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3.5 9.5 5 4h14l1.5 5.5H3.5ZM5 12v8h14v-8M10 20v-4.5h4V20" />
    </svg>
  );
}

/**
 * Escena de la portada (hueco de S-150, que S-151 reemplaza por la ilustración).
 * Interfaz estable: un `<figure>` 16:10 con el texto alternativo y sin propiedades.
 * Mientras no llegue la ilustración se ve como dos paneles con su rótulo y una línea de plata entre ellos.
 */
export function Escena() {
  return (
    <figure
      role="img"
      aria-label={TEXTOS.escenaAlt}
      className="relative m-0 grid aspect-[16/10] w-full grid-cols-2 gap-3 sm:gap-4"
    >
      <div aria-hidden="true" className="flex flex-col justify-between rounded-tarjeta bg-carbon p-3 text-plata sm:p-5">
        <Celular />
        <p className="text-xs font-medium leading-snug text-texto sm:text-sm">{TEXTOS.escenaAfuera}</p>
      </div>
      <div aria-hidden="true" className="flex flex-col items-end justify-between rounded-tarjeta bg-carbon p-3 text-plata sm:p-5">
        <Tienda />
        <p className="text-right text-xs font-medium leading-snug text-texto sm:text-sm">{TEXTOS.escenaTienda}</p>
      </div>
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-[20%] top-[34%] flex items-center">
        <span className="size-2 shrink-0 rounded-full bg-plata" />
        <span className="h-px flex-1 bg-plata" />
        <span className="size-2 shrink-0 rounded-full bg-plata" />
      </div>
    </figure>
  );
}
