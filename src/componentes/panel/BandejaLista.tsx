"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { formatoCop, leerMontoCop } from "@/dominio/dinero";
import type { Categoria, MotivoExcepcion, Periodo } from "@/dominio/tipos";
import { fechaHora } from "./fechas";
import { nombreParaMostrar } from "./nombre-comercio";
import {
  minutosEnEspera,
  NOMBRES_CATEGORIA,
  rangoLimite,
  textoMotivo,
  textoResultado,
  textoSubirLimite,
  TEXTO_FALLO_ENVIO,
  textoAyudaRango,
  sufijoEspera,
  textoLimiteInvalido,
  textoNoAlcanza,
  TEXTO_YA_RESUELTA,
  type EstadoResuelto,
} from "./textos-bandeja";

/** Lo que el servidor le pasa a la bandeja: datos de la solicitud, ya leídos por RLS. */
export interface SolicitudVista {
  id: string;
  creadoEn: string;
  persona: string;
  comercio: string;
  ciudad: string;
  categoria: Categoria | null;
  montoCop: number | null;
  motivos: MotivoExcepcion[];
  motivoPersona: string | null;
  resumen: string | null;
  /** Redactado por IA (`borrador_origen = 'ia'`) o resumen automático. */
  origenIa: boolean;
  /** Texto de cada opción del borrador; `null` si no hay borrador válido. */
  opciones: { unaVez: string; subirLimite: string | null; rechazar: string } | null;
  puedeSubir: boolean;
  topePagoCop: number;
  cupoCop: number;
  periodo: Periodo;
  maxPagosDia: number;
  /** Gastado en el periodo en curso de su llave (mismo cálculo del panel). */
  gastadoPeriodoCop: number;
}

type Accion = "aprobar_una_vez" | "subir_limite" | "rechazar";
type Tono = "ok" | "aviso" | "neutro";

interface Cerrada {
  solicitud: SolicitudVista;
  mensaje: string;
  aviso: string | null;
  tono: Tono;
}

const VISIBLE_CONFIRMACION_MS = 12_000;
const RELOJ_MS = 30_000;

/** Reloj del navegador, redondeado a 30 s. En el servidor vale 0 (sin resaltado hasta hidratar). */
function suscribirReloj(aviso: () => void): () => void {
  const t = setInterval(aviso, RELOJ_MS);
  return () => clearInterval(t);
}
const leerReloj = () => Math.floor(Date.now() / RELOJ_MS) * RELOJ_MS;
const relojServidor = () => 0;

/**
 * Bandeja del panel (S-121). Solo escribe a través de
 * `POST /api/panel/excepciones/[id]` (S-118): el navegador nunca toca la base.
 * Las solicitudes resueltas aquí quedan unos segundos como confirmación aunque
 * el servidor ya no las liste, para que el mensaje no desaparezca de golpe.
 */
export function BandejaLista({ solicitudes }: { solicitudes: SolicitudVista[] }) {
  const [inicial] = useState(() => new Set(solicitudes.map((s) => s.id)));
  const [cerradas, setCerradas] = useState<Record<string, Cerrada>>({});

  const cerrar = (c: Cerrada) => setCerradas((prev) => ({ ...prev, [c.solicitud.id]: c }));
  const descartar = (id: string) =>
    setCerradas((prev) => {
      const resto = { ...prev };
      delete resto[id];
      return resto;
    });

  const porId = new Map<string, SolicitudVista>();
  for (const c of Object.values(cerradas)) porId.set(c.solicitud.id, c.solicitud);
  for (const s of solicitudes) porId.set(s.id, s);
  const lista = [...porId.values()].sort((a, b) => a.creadoEn.localeCompare(b.creadoEn));
  if (lista.length === 0) return null;

  const pendientes = lista.filter((s) => !cerradas[s.id]).length;

  return (
    <div aria-live="polite" className="flex flex-col gap-3">
      <h2 className="flex items-baseline justify-between gap-3 text-base font-semibold text-stone-900">
        <span>Necesitan tu decisión</span>
        {pendientes > 0 ? (
          <span className="rounded-full bg-amber-200 px-2.5 py-0.5 text-xs font-semibold text-amber-950">
            {pendientes === 1 ? "1 solicitud" : `${pendientes} solicitudes`}
          </span>
        ) : null}
      </h2>
      <ul className="flex flex-col gap-4">
        {lista.map((s) => {
          const cerrada = cerradas[s.id];
          return (
            <li key={s.id}>
              {cerrada ? (
                <Confirmacion cerrada={cerrada} onDescartar={() => descartar(s.id)} />
              ) : (
                <TarjetaSolicitud solicitud={s} nueva={!inicial.has(s.id)} onCerrada={cerrar} />
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Confirmacion({ cerrada, onDescartar }: { cerrada: Cerrada; onDescartar: () => void }) {
  const descartar = useRef(onDescartar);
  useEffect(() => {
    descartar.current = onDescartar;
  });
  useEffect(() => {
    const t = setTimeout(() => descartar.current(), VISIBLE_CONFIRMACION_MS);
    return () => clearTimeout(t);
  }, []);
  const colores =
    cerrada.tono === "ok"
      ? "border-teal-300 bg-teal-50 text-teal-950"
      : "border-stone-300 bg-white text-stone-900";
  return (
    <div role="status" className={`flex flex-col gap-2 rounded-2xl border p-4 ${colores}`}>
      <p className="text-sm font-medium">
        <bdi>{nombreParaMostrar(cerrada.solicitud.comercio)}</bdi>
        {": "}
        {cerrada.mensaje}
      </p>
      {cerrada.aviso ? <p className="text-sm text-amber-900">{cerrada.aviso}</p> : null}
      <button
        type="button"
        onClick={onDescartar}
        className="self-start rounded-lg px-2 py-1 text-xs font-medium text-stone-700 underline hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
      >
        Entendido
      </button>
    </div>
  );
}

interface RespuestaApi {
  ok: boolean;
  estado: EstadoResuelto | null;
  aviso: string | null;
  motivo: string | null;
  minimoCop: number | null;
  maximoCop: number | null;
}

function leerRespuesta(crudo: unknown): RespuestaApi {
  const o = typeof crudo === "object" && crudo !== null ? (crudo as Record<string, unknown>) : {};
  const estado = o.estado;
  return {
    ok: o.ok === true,
    estado: estado === "aprobada_una_vez" || estado === "limite_subido" || estado === "rechazada" ? estado : null,
    aviso: typeof o.aviso === "string" ? o.aviso : null,
    motivo: typeof o.motivo === "string" ? o.motivo : null,
    minimoCop: typeof o.minimoCop === "number" && Number.isFinite(o.minimoCop) ? o.minimoCop : null,
    maximoCop: typeof o.maximoCop === "number" && Number.isFinite(o.maximoCop) ? o.maximoCop : null,
  };
}

function TarjetaSolicitud({
  solicitud: s,
  nueva,
  onCerrada,
}: {
  solicitud: SolicitudVista;
  nueva: boolean;
  onCerrada: (c: Cerrada) => void;
}) {
  const router = useRouter();
  // Una tarjeta que llega con el panel ya abierto entra suave; la inicial no se oculta antes de hidratar.
  const [entro, setEntro] = useState(!nueva);
  const [enviando, setEnviando] = useState<Accion | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const rango = s.montoCop === null ? null : rangoLimite(s.motivos, { ...s, montoCop: s.montoCop });
  // Precarga el mínimo con el que el pago cabe (por cupo: gastado + pago), no el monto a secas.
  const [textoLimite, setTextoLimite] = useState(rango ? String(rango.minimo) : "");
  const ahora = useSyncExternalStore(suscribirReloj, leerReloj, relojServidor);
  const espera = minutosEnEspera(s.creadoEn, ahora);
  const [error, setError] = useState<string | null>(null);
  const bloqueo = useRef(false);

  useEffect(() => {
    if (entro) return;
    const f = requestAnimationFrame(() => setEntro(true));
    return () => cancelAnimationFrame(f);
  }, [entro]);

  const valorLimite = leerMontoCop(textoLimite.trim());
  const limiteValido =
    rango !== null && valorLimite !== null && valorLimite >= rango.minimo && valorLimite <= rango.maximo;

  async function resolver(accion: Accion, nuevoLimiteCop: number | null) {
    if (bloqueo.current) return; // un doble clic no envía dos veces
    bloqueo.current = true;
    setEnviando(accion);
    setError(null);
    try {
      const r = await fetch(`/api/panel/excepciones/${encodeURIComponent(s.id)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          accion === "subir_limite" && nuevoLimiteCop !== null ? { accion, nuevoLimiteCop } : { accion },
        ),
      });
      if (r.status === 401) {
        router.push("/");
        return;
      }
      const cuerpo = leerRespuesta(await r.json().catch(() => null));
      if (r.status === 409) {
        onCerrada({ solicitud: s, mensaje: TEXTO_YA_RESUELTA, aviso: null, tono: "neutro" });
        router.refresh();
        return;
      }
      if (r.status === 404) {
        onCerrada({ solicitud: s, mensaje: "Esta solicitud ya no existe en tu espacio.", aviso: null, tono: "neutro" });
        router.refresh();
        return;
      }
      if (r.status === 400 && cuerpo.motivo === "NO_ALCANZA") {
        setError(textoNoAlcanza(cuerpo.minimoCop));
        return;
      }
      if (r.status === 400 && cuerpo.motivo === "LIMITE_INVALIDO") {
        setError(textoLimiteInvalido(cuerpo.minimoCop, cuerpo.maximoCop));
        return;
      }
      if (!r.ok || !cuerpo.ok || cuerpo.estado === null) {
        setError("No se pudo resolver la solicitud. Intenta de nuevo.");
        return;
      }
      onCerrada({
        solicitud: s,
        mensaje: textoResultado(cuerpo.estado, s.persona, s.montoCop, nuevoLimiteCop),
        aviso: cuerpo.aviso === "fallo_envio" ? TEXTO_FALLO_ENVIO : null,
        tono: "ok",
      });
      router.refresh();
    } catch {
      setError("No se pudo resolver la solicitud. Revisa tu conexión e intenta de nuevo.");
    } finally {
      bloqueo.current = false;
      setEnviando(null);
    }
  }

  const ocupado = enviando !== null;
  const monto = s.montoCop === null ? null : formatoCop(s.montoCop);
  const datosMotivo = { ...s, categoria: s.categoria };

  return (
    <article
      aria-labelledby={`sol-${s.id}`}
      className={`flex flex-col gap-4 rounded-2xl border-2 bg-amber-50 p-4 shadow-sm transition-all duration-500 motion-reduce:transition-none sm:p-5 ${
        espera === null ? "border-amber-400" : "border-4 border-amber-600"
      } ${
        entro ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"
      }`}
    >
      <div className="flex flex-col gap-1">
        <p className="flex flex-wrap items-center gap-x-2 text-xs font-semibold uppercase tracking-wide text-amber-900">
          {espera === null ? (
            <span>{nueva ? "Solicitud nueva" : "Solicitud de excepción"}</span>
          ) : (
            <span className="text-red-900">
              <bdi>{s.persona}</bdi>
              {sufijoEspera(espera)}
            </span>
          )}
          <span className="font-normal normal-case tracking-normal text-amber-800">{fechaHora(s.creadoEn)}</span>
        </p>
        <h3 id={`sol-${s.id}`} className="break-words text-lg font-semibold leading-snug text-stone-900">
          <bdi>{s.persona}</bdi>
          {" quiere pagar "}
          {monto ? <span className="whitespace-nowrap tabular-nums">{monto}</span> : "un pago"}
          {" en "}
          <bdi>{nombreParaMostrar(s.comercio)}</bdi>
        </h3>
        <p className="text-sm text-stone-700">
          <bdi>{nombreParaMostrar(s.ciudad)}</bdi>
          {s.categoria ? ` · ${NOMBRES_CATEGORIA[s.categoria]}` : ""}
        </p>
      </div>

      <div>
        <p className="text-xs font-semibold text-stone-700">Por qué te lo pide el sistema</p>
        <ul className="mt-1 list-disc pl-5 text-sm text-stone-900">
          {s.motivos.map((m) => (
            <li key={m}>{textoMotivo(m, datosMotivo)}</li>
          ))}
        </ul>
      </div>

      {s.motivoPersona ? (
        <figure className="rounded-xl border border-stone-300 bg-white p-3">
          <figcaption className="text-xs font-semibold text-stone-700">
            <bdi>{s.persona}</bdi>
            {" escribió:"}
          </figcaption>
          <blockquote className="mt-1 break-words border-l-4 border-stone-300 pl-3 text-sm italic text-stone-900">
            {"“"}
            <bdi>{s.motivoPersona}</bdi>
            {"”"}
          </blockquote>
        </figure>
      ) : null}

      {s.resumen ? (
        <div className="rounded-xl bg-white/70 p-3">
          <p className="text-xs font-medium text-stone-600">
            {s.origenIa ? "Redactado por IA a partir de tus datos" : "Resumen automático"}
          </p>
          <p className="mt-1 break-words text-sm text-stone-900">
            <bdi>{s.resumen}</bdi>
          </p>
        </div>
      ) : null}

      <div className="flex flex-col gap-4 border-t border-amber-300 pt-4">
        <Opcion
          boton={
            <button
              type="button"
              onClick={() => void resolver("aprobar_una_vez", null)}
              disabled={ocupado}
              className="flex w-full flex-col items-center rounded-2xl bg-teal-900 px-5 py-3 text-base font-semibold text-white hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:cursor-wait disabled:opacity-60"
            >
              <span>{enviando === "aprobar_una_vez" ? "Aprobando…" : "Aprobar esta vez"}</span>
              {monto ? <span className="text-xs font-normal text-teal-100">{`Solo este pago de ${monto}`}</span> : null}
            </button>
          }
          texto={s.opciones?.unaVez ?? null}
        />

        {s.puedeSubir ? (
          subiendo ? (
            <div role="group" aria-label="Subir el límite" className="flex flex-col gap-2 rounded-2xl border border-stone-300 bg-white p-3">
              <label htmlFor={`limite-${s.id}`} className="text-sm font-medium text-stone-900">
                Nuevo límite (COP)
              </label>
              <input
                id={`limite-${s.id}`}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={textoLimite}
                onChange={(e) => setTextoLimite(e.target.value)}
                disabled={ocupado}
                aria-invalid={!limiteValido}
                aria-describedby={`limite-ayuda-${s.id}`}
                className="w-full rounded-xl border border-stone-400 bg-white px-3 py-2 text-base tabular-nums text-stone-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:opacity-60"
              />
              <p id={`limite-ayuda-${s.id}`} className="text-sm text-stone-700">
                {limiteValido && valorLimite !== null
                  ? textoSubirLimite(s.motivos, s, valorLimite)
                  : rango
                    ? textoAyudaRango(rango.minimo, rango.maximo)
                    : ""}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => valorLimite !== null && void resolver("subir_limite", valorLimite)}
                  disabled={ocupado || !limiteValido}
                  className="rounded-xl bg-slate-800 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {enviando === "subir_limite"
                    ? "Subiendo…"
                    : limiteValido && valorLimite !== null
                      ? `Confirmar: subir a ${formatoCop(valorLimite)}`
                      : "Confirmar"}
                </button>
                <button
                  type="button"
                  onClick={() => setSubiendo(false)}
                  disabled={ocupado}
                  className="rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-900 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:opacity-60"
                >
                  Cancelar
                </button>
              </div>
              <p className="text-xs text-stone-600">Al confirmar, la regla cambia para todos sus pagos de ahí en adelante.</p>
            </div>
          ) : (
            <Opcion
              boton={
                <button
                  type="button"
                  onClick={() => setSubiendo(true)}
                  disabled={ocupado}
                  className="w-full rounded-2xl border border-slate-500 bg-white px-5 py-3 text-base font-semibold text-slate-900 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:cursor-wait disabled:opacity-60"
                >
                  Subir el límite
                </button>
              }
              texto={s.opciones?.subirLimite ?? null}
            />
          )
        ) : null}

        <Opcion
          boton={
            <button
              type="button"
              onClick={() => void resolver("rechazar", null)}
              disabled={ocupado}
              className="w-full rounded-2xl border border-red-300 bg-white px-5 py-3 text-base font-semibold text-red-900 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-800 disabled:cursor-wait disabled:opacity-60"
            >
              {enviando === "rechazar" ? "Rechazando…" : "Rechazar"}
            </button>
          }
          texto={s.opciones?.rechazar ?? null}
        />

        {error ? (
          <p role="alert" className="text-sm font-medium text-red-800">
            {error}
          </p>
        ) : null}
      </div>
    </article>
  );
}

function Opcion({ boton, texto }: { boton: React.ReactNode; texto: string | null }) {
  return (
    <div className="flex flex-col gap-1.5">
      {boton}
      {texto ? (
        <p className="break-words px-1 text-sm text-stone-700">
          <bdi>{texto}</bdi>
        </p>
      ) : null}
    </div>
  );
}
