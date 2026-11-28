"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type EstadoLlave = "invitada" | "activa" | "congelada";

interface Props {
  llaveId: string;
  nombre: string;
  estado: EstadoLlave;
  tieneChat: boolean;
}

/**
 * Congelar (con confirmación) y descongelar (inmediato) vía
 * `POST /api/panel/llaves/[id]/estado`. La pantalla se refresca con lo que
 * diga el servidor, no con lo que el navegador supone.
 */
export function BotonCongelar({ llaveId, nombre, estado, tieneChat }: Props) {
  const router = useRouter();
  const [confirmando, setConfirmando] = useState(false);
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const congelada = estado === "congelada";

  async function cambiar(destino: "congelada" | "activa") {
    setTrabajando(true);
    setError(null);
    setAviso(null);
    try {
      const r = await fetch(`/api/panel/llaves/${encodeURIComponent(llaveId)}/estado`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ estado: destino }),
      });
      if (r.status === 401) {
        router.push("/");
        return;
      }
      if (!r.ok) {
        setError(
          r.status === 404
            ? "Esta llave ya no existe en tu espacio."
            : destino === "congelada"
              ? "No se pudo congelar. Intenta de nuevo."
              : "No se pudo descongelar. Intenta de nuevo.",
        );
        return;
      }
      const cuerpo = (await r.json()) as { estado?: unknown };
      if (destino === "activa" && cuerpo.estado === "invitada") {
        setAviso(`${nombre} todavía no abrió el bot, así que queda como invitada. Invítala para que pueda pagar.`);
      }
      setConfirmando(false);
      router.refresh();
    } catch {
      setError("No se pudo cambiar el estado. Revisa tu conexión e intenta de nuevo.");
    } finally {
      setTrabajando(false);
    }
  }

  if (congelada) {
    return (
      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={() => cambiar("activa")}
          disabled={trabajando}
          className="w-full rounded-2xl bg-teal-900 px-5 py-4 text-base font-semibold text-white hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:cursor-wait disabled:opacity-60"
        >
          {trabajando ? "Descongelando…" : "Descongelar"}
        </button>
        <p className="text-sm text-stone-600">
          {tieneChat
            ? "Mientras está congelada, ningún pago pasa."
            : "Mientras está congelada, ningún pago pasa. Al descongelar quedará como invitada hasta que abra el bot."}
        </p>
        <Mensajes error={error} aviso={aviso} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {confirmando ? (
        <div role="alertdialog" aria-labelledby="titulo-congelar" className="flex flex-col gap-3 rounded-2xl border border-slate-300 bg-slate-50 p-4">
          <p id="titulo-congelar" className="text-sm font-medium text-slate-900">
            <>
              {"¿Congelar la llave de "}
              <bdi>{nombre}</bdi>
              {"? No podrá pagar nada hasta que la descongeles."}
            </>
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => cambiar("congelada")}
              disabled={trabajando}
              className="rounded-xl bg-slate-800 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:cursor-wait disabled:opacity-60"
            >
              {trabajando ? "Congelando…" : "Sí, congelar"}
            </button>
            <button
              type="button"
              onClick={() => setConfirmando(false)}
              disabled={trabajando}
              className="rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-900 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:opacity-60"
            >
              Cancelar
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setConfirmando(true)}
          className="w-full rounded-2xl border border-slate-400 bg-white px-5 py-4 text-base font-semibold text-slate-900 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
        >
          Congelar
        </button>
      )}
      <Mensajes error={error} aviso={aviso} />
    </div>
  );
}

function Mensajes({ error, aviso }: { error: string | null; aviso: string | null }) {
  return (
    <>
      {error ? (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      ) : null}
      {aviso ? (
        <p role="status" className="text-sm text-stone-700">
          <bdi>{aviso}</bdi>
        </p>
      ) : null}
    </>
  );
}
