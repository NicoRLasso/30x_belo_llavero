'use client';

import { useRef, useState } from 'react';
import { estilos as styles } from './estilos';
import { HISTORIA } from './textosHistoria';

/**
 * Pausa y reanuda la animación de la historia (S-152). Es el único JavaScript de cliente de la
 * escena: la animación corre sola con CSS y este botón solo añade o quita la clase `pausada`
 * en la raíz (`[data-escena-historia]`), que pone `animation-play-state: paused`.
 * Con "reducir movimiento" no hay animación y el botón se oculta.
 */
export function BotonPausa() {
  const [pausada, setPausada] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);

  function alternar() {
    const siguiente = !pausada;
    const clase = styles.pausada;
    if (clase) ref.current?.closest('[data-escena-historia]')?.classList.toggle(clase, siguiente);
    setPausada(siguiente);
  }

  return (
    <button
      ref={ref}
      type="button"
      onClick={alternar}
      aria-pressed={pausada}
      aria-label={pausada ? HISTORIA.reanudar : HISTORIA.pausar}
      title={pausada ? HISTORIA.reanudar : HISTORIA.pausar}
      className="relative inline-flex size-11 flex-none cursor-pointer items-center justify-center rounded-full border border-marca-200 bg-white text-marca-700 transition-colors hover:bg-marca-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca-600 motion-reduce:hidden"
    >
      <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden="true">
        {pausada ? <path d="M8 5.5v13l11-6.5z" /> : <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" />}
      </svg>
    </button>
  );
}
