"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { EnlaceInvitacion, pedirInvitacion } from "./Invitacion";

/**
 * Paso 2 de "Pruébalo tú": crea la invitación de la llave de Gloria y abre
 * t.me en otra pestaña. La pestaña se abre en el mismo toque (antes de esperar
 * a la red) para que el navegador no la bloquee; si no se pudo abrir, el
 * enlace queda a la vista, con "Mostrar QR" para el celular.
 */
export function AbrirComoGloria({ llaveId }: { llaveId: string }) {
  const router = useRouter();
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enlace, setEnlace] = useState<string | null>(null);

  async function abrir() {
    setTrabajando(true);
    setError(null);
    const pestana = window.open("about:blank", "_blank");
    if (pestana) pestana.opener = null;
    const r = await pedirInvitacion(llaveId);
    setTrabajando(false);
    if (!r.ok) {
      pestana?.close();
      if (r.sinSesion) {
        router.push("/");
        return;
      }
      setError(r.mensaje);
      return;
    }
    if (pestana && !pestana.closed) {
      pestana.location.href = r.enlace;
    } else {
      setEnlace(r.enlace);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <button
        type="button"
        onClick={abrir}
        disabled={trabajando}
        className="min-h-11 w-full rounded-full bg-marca-600 px-4 py-3 text-sm font-semibold text-white shadow-boton transition-colors hover:bg-marca-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca-600 disabled:cursor-wait disabled:opacity-60"
      >
        {trabajando ? "Preparando el bot…" : "Abrir el bot como Gloria"}
      </button>
      {error ? (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      ) : null}
      {enlace ? (
        <>
          <p className="text-sm text-stone-700">Tu navegador no abrió la pestaña. Usa este enlace:</p>
          <EnlaceInvitacion enlace={enlace} nombre="Gloria" onListo={() => setEnlace(null)} />
        </>
      ) : null}
    </div>
  );
}
