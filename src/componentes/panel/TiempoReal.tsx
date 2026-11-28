"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { crearClienteNavegador } from "@/auth/navegador";

type Estado = "conectando" | "en_vivo" | "reconectando" | "sin_sesion";

const TABLAS = ["movimientos", "solicitudes_excepcion", "llaves", "belo_saldos"] as const;
const ANTIRREBOTE_MS = 300;
const SONDEO_MS = 5_000;
const ESPERA_CONEXION_MS = 8_000;

/**
 * Tiempo real del panel (S-121). Se monta una vez en el marco del panel.
 *
 * Seguridad: el canal se autentica con el token de la sesión anónima del
 * visitante (`realtime.setAuth`, ANTES de abrir el canal) y se vuelve a
 * autenticar cuando el token se renueva. Cada tabla se escucha con el filtro
 * `dueno_id` del visitante además de RLS. Los eventos no se leen: cualquiera
 * solo pide al servidor que vuelva a pintar el panel (`router.refresh()`), así
 * que ningún dato viaja por el canal hasta la pantalla y los eventos de borrado
 * (que no pasan por RLS) no se muestran.
 *
 * Respaldo: si el canal no conecta o se cae, se refresca cada 5 s y el
 * indicador lo dice. Como la pantalla se repinta desde el servidor, no se
 * duplican filas.
 */
export function TiempoReal() {
  const router = useRouter();
  const [estado, setEstado] = useState<Estado>("conectando");

  useEffect(() => {
    let cancelado = false;
    let antirrebote: ReturnType<typeof setTimeout> | undefined;
    let sondeo: ReturnType<typeof setInterval> | undefined;
    let espera: ReturnType<typeof setTimeout> | undefined;
    let cerrarCanal: (() => void) | undefined;

    const refrescar = () => {
      clearTimeout(antirrebote);
      antirrebote = setTimeout(() => router.refresh(), ANTIRREBOTE_MS);
    };
    const iniciarRespaldo = () => {
      if (cancelado) return;
      setEstado("reconectando");
      sondeo ??= setInterval(() => router.refresh(), SONDEO_MS);
    };
    const detenerRespaldo = () => {
      clearInterval(sondeo);
      sondeo = undefined;
    };

    async function conectar() {
      let supabase;
      try {
        supabase = crearClienteNavegador();
      } catch {
        iniciarRespaldo();
        return;
      }
      const { data } = await supabase.auth.getSession();
      if (cancelado) return;
      const sesion = data.session;
      if (!sesion) {
        // Sin sesión no hay nada que escuchar; la página lleva a la entrada.
        setEstado("sin_sesion");
        return;
      }
      await supabase.realtime.setAuth(sesion.access_token);
      if (cancelado) return;

      const duenoId = sesion.user.id;
      const canal = supabase.channel(`panel-${duenoId}`);
      for (const tabla of TABLAS) {
        canal.on("postgres_changes", { event: "*", schema: "public", table: tabla, filter: `dueno_id=eq.${duenoId}` }, refrescar);
      }

      // Cuando el token se renueva, el canal sigue con el token nuevo.
      const { data: suscripcionAuth } = supabase.auth.onAuthStateChange((_evento, sesionNueva) => {
        if (sesionNueva) void supabase.realtime.setAuth(sesionNueva.access_token);
      });

      espera = setTimeout(iniciarRespaldo, ESPERA_CONEXION_MS);
      canal.subscribe((estadoCanal) => {
        if (cancelado) return;
        if (estadoCanal === "SUBSCRIBED") {
          clearTimeout(espera);
          detenerRespaldo();
          setEstado("en_vivo");
          // Cubre lo que pasó entre pintar la página y conectar (o durante una caída).
          refrescar();
        } else if (estadoCanal === "CHANNEL_ERROR" || estadoCanal === "TIMED_OUT" || estadoCanal === "CLOSED") {
          iniciarRespaldo();
        }
      });

      cerrarCanal = () => {
        suscripcionAuth.subscription.unsubscribe();
        void supabase.removeChannel(canal);
      };
    }

    void conectar().catch(() => iniciarRespaldo());

    return () => {
      cancelado = true;
      clearTimeout(antirrebote);
      clearTimeout(espera);
      clearInterval(sondeo);
      cerrarCanal?.();
    };
  }, [router]);

  if (estado === "sin_sesion") return null;
  const enVivo = estado === "en_vivo";
  return (
    <p role="status" className="-mt-3 flex items-center justify-end gap-2 text-xs text-stone-600">
      <span
        aria-hidden="true"
        className={`size-2 rounded-full ${enVivo ? "bg-teal-600" : estado === "conectando" ? "bg-stone-400" : "bg-amber-500"}`}
      />
      {enVivo ? "En vivo" : estado === "conectando" ? "Conectando…" : "Reconectando… (se actualiza cada 5 s)"}
    </p>
  );
}
