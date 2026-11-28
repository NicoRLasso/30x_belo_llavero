"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

/**
 * Reinicia el espacio de prueba (`POST /api/demo/reiniciar`, S-107). El primer toque
 * abre una confirmación en el mismo recuadro (sin diálogo nativo) que dice qué pasa
 * con el chat de Gloria según la casilla. El foco va a "No".
 */
export function BotonReinicio() {
  const router = useRouter();
  const idCasilla = useId();
  const idConfirmacion = useId();
  const [mantener, setMantener] = useState(true);
  const [confirmando, setConfirmando] = useState(false);
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const botonNo = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (confirmando) botonNo.current?.focus();
  }, [confirmando]);

  async function reiniciar() {
    setTrabajando(true);
    setError(null);
    try {
      const r = await fetch("/api/demo/reiniciar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mantenerVinculo: mantener }),
      });
      if (r.status === 401) {
        router.push("/");
        return;
      }
      if (!r.ok) {
        setError("No se pudo reiniciar. Intenta de nuevo.");
        return;
      }
      setConfirmando(false);
      router.refresh();
    } catch {
      setError("No se pudo reiniciar. Revisa tu conexión e intenta de nuevo.");
    } finally {
      setTrabajando(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <label htmlFor={idCasilla} className="flex items-center gap-2 text-sm text-stone-700">
        <input
          id={idCasilla}
          type="checkbox"
          checked={mantener}
          onChange={(e) => setMantener(e.target.checked)}
          className="size-4 accent-teal-800"
        />
        Mantener vinculado el chat de Gloria
      </label>
      {confirmando ? (
        <div
          role="group"
          aria-labelledby={idConfirmacion}
          className="flex flex-col gap-3 rounded-xl border border-stone-300 bg-stone-50 p-3"
        >
          <p id={idConfirmacion} className="text-sm font-medium text-stone-900">
            ¿Reiniciar la demo? Se borra lo que hiciste en este espacio.
          </p>
          <p className="text-sm text-stone-700">
            {mantener
              ? "El chat de Gloria seguirá vinculado; el paso 1 no se repite."
              : "El chat de Gloria quedará desvinculado."}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={reiniciar}
              disabled={trabajando}
              className="rounded-xl bg-teal-900 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:cursor-wait disabled:opacity-60"
            >
              {trabajando ? "Reiniciando…" : "Sí, reiniciar"}
            </button>
            <button
              ref={botonNo}
              type="button"
              onClick={() => {
                setConfirmando(false);
                setError(null);
              }}
              disabled={trabajando}
              className="rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-900 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:cursor-wait disabled:opacity-60"
            >
              No
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => {
            setError(null);
            setConfirmando(true);
          }}
          className="w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-sm font-medium text-stone-900 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
        >
          Reiniciar demo
        </button>
      )}
      {error ? (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}
