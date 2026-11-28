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
      <div className="aspect-video w-full overflow-hidden rounded-2xl border border-stone-300 bg-stone-900 shadow-sm">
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
          <div className="flex size-full flex-col items-center justify-center gap-3 p-6 text-center text-stone-100">
            <span aria-hidden="true" className="flex size-14 items-center justify-center rounded-full border border-stone-500">
              <svg viewBox="0 0 24 24" className="size-6 translate-x-0.5" fill="currentColor">
                <path d="M8 5.5v13l11-6.5z" />
              </svg>
            </span>
            <p className="text-lg font-semibold">{TEXTOS.videoProximamente}</p>
            <p className="max-w-xs text-sm text-stone-300">{TEXTOS.videoProximamenteDetalle}</p>
          </div>
        )}
      </div>
    </section>
  );
}
