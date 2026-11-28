"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export type ResultadoInvitacion =
  | { ok: true; enlace: string; expiraEn: string }
  | { ok: false; mensaje: string; sinSesion: boolean };

/**
 * `POST /api/panel/llaves/[id]/invitacion`. El enlace vive solo en la memoria de
 * quien lo pide: no se guarda en el navegador ni se vuelve a poder leer.
 */
export async function pedirInvitacion(llaveId: string): Promise<ResultadoInvitacion> {
  try {
    const r = await fetch(`/api/panel/llaves/${encodeURIComponent(llaveId)}/invitacion`, { method: "POST" });
    if (r.status === 401) return { ok: false, mensaje: "Tu sesión terminó.", sinSesion: true };
    if (r.status === 404) return { ok: false, mensaje: "Esta llave ya no existe en tu espacio.", sinSesion: false };
    if (!r.ok) return { ok: false, mensaje: "No pudimos crear el enlace. Intenta de nuevo.", sinSesion: false };
    const cuerpo = (await r.json()) as { enlace?: unknown; expiraEn?: unknown };
    if (typeof cuerpo.enlace !== "string" || typeof cuerpo.expiraEn !== "string") {
      return { ok: false, mensaje: "No pudimos crear el enlace. Intenta de nuevo.", sinSesion: false };
    }
    return { ok: true, enlace: cuerpo.enlace, expiraEn: cuerpo.expiraEn };
  } catch {
    return { ok: false, mensaje: "No pudimos crear el enlace. Revisa tu conexión e intenta de nuevo.", sinSesion: false };
  }
}

/** Enlace recién creado: copiar, abrir y, solo si se pide, el QR. "Listo" lo borra de la pantalla. */
export function EnlaceInvitacion({ enlace, nombre, onListo }: { enlace: string; nombre?: string; onListo: () => void }) {
  const [copiado, setCopiado] = useState<"si" | "no" | null>(null);
  const [qr, setQr] = useState<{ estado: "oculto" } | { estado: "cargando" } | { estado: "listo"; url: string } | { estado: "error" }>({
    estado: "oculto",
  });

  async function copiar() {
    try {
      await navigator.clipboard.writeText(enlace);
      setCopiado("si");
    } catch {
      setCopiado("no");
    }
  }

  async function mostrarQr() {
    setQr({ estado: "cargando" });
    try {
      const { default: QRCode } = await import("qrcode");
      const url = await QRCode.toDataURL(enlace, { margin: 2, width: 256, errorCorrectionLevel: "M" });
      setQr({ estado: "listo", url });
    } catch {
      setQr({ estado: "error" });
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-teal-200 bg-teal-50 p-4" role="status">
      <p className="text-sm font-medium text-teal-950">Enlace listo para enviar</p>
      <input
        readOnly
        value={enlace}
        aria-label="Enlace de invitación"
        onFocus={(e) => e.currentTarget.select()}
        className="w-full rounded-xl border border-teal-200 bg-white px-3 py-2 text-sm text-stone-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
      />
      <p className="text-sm text-teal-900">Caduca en 24 horas. Sirve una sola vez.</p>
      <p className="text-xs text-teal-800">Solo se muestra ahora: si cierras esto, tendrás que crear otro enlace.</p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={copiar}
          className="rounded-xl bg-teal-900 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
        >
          Copiar
        </button>
        <a
          href={enlace}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-xl border border-teal-300 bg-white px-4 py-2 text-sm font-medium text-teal-950 hover:bg-teal-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
        >
          Abrir en Telegram
        </a>
        {qr.estado === "listo" ? (
          <button
            type="button"
            onClick={() => setQr({ estado: "oculto" })}
            className="rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-900 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          >
            Ocultar QR
          </button>
        ) : (
          <button
            type="button"
            onClick={mostrarQr}
            disabled={qr.estado === "cargando"}
            className="rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-900 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:cursor-wait disabled:opacity-60"
          >
            {qr.estado === "cargando" ? "Generando…" : "Mostrar QR"}
          </button>
        )}
      </div>
      {copiado === "si" ? <p className="text-sm text-teal-900">Enlace copiado.</p> : null}
      {copiado === "no" ? (
        <p role="alert" className="text-sm text-red-700">
          No se pudo copiar solo. Toca el enlace y cópialo a mano.
        </p>
      ) : null}
      {qr.estado === "error" ? (
        <p role="alert" className="text-sm text-red-700">
          No se pudo generar el QR. Usa el enlace.
        </p>
      ) : null}
      {qr.estado === "listo" ? (
        <div className="flex flex-col items-center gap-2 rounded-xl bg-white p-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- data URL local, no hay nada que optimizar */}
          <img src={qr.url} alt="Código QR del enlace de invitación" width={256} height={256} className="size-56" />
          {nombre ? (
            <p className="text-xs text-stone-600">
              {"Escanéalo con el celular de "}
              <bdi>{nombre}</bdi>
              {"."}
            </p>
          ) : null}
        </div>
      ) : null}
      <button
        type="button"
        onClick={onListo}
        className="w-fit text-sm font-medium text-teal-900 underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
      >
        Listo, ocultar el enlace
      </button>
    </div>
  );
}

/** Sección "Invitar" de la pantalla de la llave. */
export function Invitacion({ llaveId, nombre, tieneChat }: { llaveId: string; nombre: string; tieneChat: boolean }) {
  const router = useRouter();
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enlace, setEnlace] = useState<string | null>(null);

  async function crear() {
    setTrabajando(true);
    setError(null);
    const r = await pedirInvitacion(llaveId);
    setTrabajando(false);
    if (r.ok) {
      setEnlace(r.enlace);
      return;
    }
    if (r.sinSesion) {
      router.push("/");
      return;
    }
    setError(r.mensaje);
  }

  return (
    <section aria-labelledby="titulo-invitar" className="flex flex-col gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
      <h2 id="titulo-invitar" className="text-base font-semibold">
        Invitar
      </h2>
      <p className="text-sm text-stone-700">
        {tieneChat ? (
          <>
            <bdi>{nombre}</bdi>
            {" ya tiene el bot. Crea otro enlace solo si quieres vincular otro Telegram; el anterior deja de servir."}
          </>
        ) : (
          <>
            {"Crea un enlace para que "}
            <bdi>{nombre}</bdi>
            {" abra el bot en Telegram con esta llave."}
          </>
        )}
      </p>
      {enlace ? (
        <EnlaceInvitacion enlace={enlace} nombre={nombre} onListo={() => setEnlace(null)} />
      ) : (
        <button
          type="button"
          onClick={crear}
          disabled={trabajando}
          className="w-full rounded-xl bg-teal-900 px-4 py-3 text-sm font-medium text-white hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:cursor-wait disabled:opacity-60"
        >
          {trabajando ? "Creando enlace…" : tieneChat ? "Crear otro enlace" : "Crear enlace de invitación"}
        </button>
      )}
      {error ? (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      ) : null}
    </section>
  );
}
