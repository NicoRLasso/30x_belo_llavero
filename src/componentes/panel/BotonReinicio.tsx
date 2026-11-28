"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";

/** Reinicia el espacio de prueba (`POST /api/demo/reiniciar`, S-107) tras confirmar. */
export function BotonReinicio() {
  const router = useRouter();
  const idCasilla = useId();
  const [mantener, setMantener] = useState(false);
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function reiniciar() {
    if (!window.confirm("Esto devuelve tu espacio de prueba al estado inicial y borra lo que hayas hecho. ¿Continuar?")) {
      return;
    }
    setTrabajando(true);
    setError(null);
    try {
      const r = await fetch("/api/demo/reiniciar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mantenerVinculo: mantener }),
      });
      if (r.status === 401) {
        window.location.assign("/");
        return;
      }
      if (!r.ok) {
        setError("No se pudo reiniciar. Intenta de nuevo.");
        return;
      }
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
      <button
        type="button"
        onClick={reiniciar}
        disabled={trabajando}
        className="w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-sm font-medium text-stone-900 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:cursor-wait disabled:opacity-60"
      >
        {trabajando ? "Reiniciando…" : "Reiniciar demo"}
      </button>
      {error ? (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}
