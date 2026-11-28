'use client';

import { useActionState, useRef } from 'react';
import { TEXTOS } from '@/entrada/textos';

export type AccionProbar = () => Promise<{ ok: false; motivo: string }>;

/**
 * Botón que crea el espacio del visitante. Solo se crea al enviar el formulario
 * (POST de la Server Action), nunca al cargar ni por prefetch. Mientras espera
 * queda deshabilitado y un cerrojo evita un segundo envío por doble clic.
 */
export function BotonProbar({ accion }: { accion: AccionProbar }) {
  const enVuelo = useRef(false);
  const [resultado, enviar, pendiente] = useActionState(async () => {
    if (enVuelo.current) return null;
    enVuelo.current = true;
    try {
      return await accion();
    } finally {
      enVuelo.current = false;
    }
  }, null);

  return (
    <form action={enviar} className="flex flex-col gap-2">
      <button
        type="submit"
        disabled={pendiente}
        aria-busy={pendiente}
        className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-marca-600 px-8 py-3 text-base font-semibold text-white shadow-boton transition-colors hover:bg-marca-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca-600 disabled:cursor-wait disabled:opacity-70 sm:w-fit"
      >
        {pendiente ? (
          <span
            aria-hidden="true"
            className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white motion-reduce:animate-none"
          />
        ) : null}
        {pendiente ? TEXTOS.botonProbarEspera : TEXTOS.botonProbar}
      </button>
      <p role="status" className="min-h-5 text-sm text-red-700">
        {resultado && !resultado.ok ? TEXTOS.errorProbar : ''}
      </p>
    </form>
  );
}
