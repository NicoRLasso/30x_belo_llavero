'use client';

import { useId, useRef, useState } from 'react';
import { TEXTOS } from '@/entrada/textos';

type Estado = 'reposo' | 'copiado' | 'manual';

/**
 * Copia el código del QR al portapapeles. Si `navigator.clipboard` no está o
 * falla, muestra el código en un campo de solo lectura ya seleccionado.
 */
export function CopiarCodigo({
  codigo,
  comercio,
  idDescripcion,
}: {
  codigo: string;
  comercio: string;
  /** Id del elemento que nombra el QR (el comercio), para que el lector de pantalla distinga los cuatro botones. */
  idDescripcion: string;
}) {
  const [estado, setEstado] = useState<Estado>('reposo');
  const campo = useRef<HTMLTextAreaElement>(null);
  const idCampo = useId();

  async function copiar() {
    try {
      if (!navigator.clipboard) throw new Error('sin portapapeles');
      await navigator.clipboard.writeText(codigo);
      setEstado('copiado');
      window.setTimeout(() => setEstado((e) => (e === 'copiado' ? 'reposo' : e)), 3000);
    } catch {
      setEstado('manual');
      window.setTimeout(() => {
        campo.current?.focus();
        campo.current?.select();
      }, 0);
    }
  }

  return (
    <div className="flex w-full flex-col gap-2">
      <button
        type="button"
        onClick={copiar}
        aria-describedby={idDescripcion}
        className="min-h-11 w-full rounded-full bg-titular px-4 py-2 text-sm font-semibold text-black hover:bg-marca-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-menta print:hidden"
      >
        {TEXTOS.copiar}
      </button>
      <p role="status" className="min-h-5 text-center text-sm font-medium text-menta print:text-black">
        {estado === 'copiado' ? TEXTOS.copiado : ''}
      </p>
      {estado === 'manual' ? (
        <div className="flex flex-col gap-1">
          <p className="text-xs text-texto-suave">{TEXTOS.copiarFallo}</p>
          <label htmlFor={idCampo} className="sr-only">
            {TEXTOS.campoCodigo}: {comercio}
          </label>
          <textarea
            id={idCampo}
            ref={campo}
            readOnly
            rows={4}
            value={codigo}
            onFocus={(e) => e.currentTarget.select()}
            className="w-full resize-none rounded-lg border border-white/30 bg-noche p-2 font-mono text-xs text-texto focus-visible:outline-2 focus-visible:outline-menta"
          />
        </div>
      ) : null}
    </div>
  );
}
