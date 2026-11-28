import { URL_VIDEO } from '@/entrada/config';
import { TEXTOS } from '@/entrada/textos';

function esArchivoDeVideo(url: string): boolean {
  return /\.(mp4|webm)(\?.*)?$/i.test(url);
}

/** Video del recorrido, o el recuadro "próximamente" si `URL_VIDEO` está vacío o no es https. */
export function Video({ url = URL_VIDEO }: { url?: string }) {
  const valida = url.startsWith('https://');
  return (
    <section aria-labelledby="titulo-video" className="flex flex-col gap-3">
      <h2 id="titulo-video" className="sr-only">
        {TEXTOS.videoTitulo}
      </h2>
      <div className={`w-full overflow-hidden rounded-tarjeta border border-white/10 bg-carbon-2 ${valida ? 'aspect-video' : 'min-h-48 sm:min-h-56'}`}>
        {valida && esArchivoDeVideo(url) ? (
          <video src={url} controls preload="metadata" className="size-full" aria-label={TEXTOS.videoTituloAccesible} />
        ) : valida ? (
          <iframe
            src={url}
            title={TEXTOS.videoTituloAccesible}
            loading="lazy"
            allow="fullscreen; picture-in-picture"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            className="size-full border-0"
          />
        ) : (
          <div className="flex min-h-48 size-full flex-col items-center justify-center gap-4 p-6 text-center text-titular sm:min-h-56 sm:flex-row sm:gap-6 sm:text-left">
            <span aria-hidden="true" className="flex size-14 items-center justify-center rounded-full border border-texto-suave">
              <svg viewBox="0 0 24 24" className="size-6 translate-x-0.5" fill="currentColor">
                <path d="M8 5.5v13l11-6.5z" />
              </svg>
            </span>
            <p className="text-lg font-semibold">{TEXTOS.videoProximamente}</p>
            <p className="max-w-xs text-sm text-texto-suave">{TEXTOS.videoProximamenteDetalle}</p>
          </div>
        )}
      </div>
    </section>
  );
}
