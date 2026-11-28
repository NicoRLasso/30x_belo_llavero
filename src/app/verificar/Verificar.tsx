"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { crearControlador, estadoVistaDe, type Controlador, type Pantalla } from "./controlador";
import { Tarjeta } from "./Tarjeta";

const CARGANDO: Pantalla = { tipo: "cargando" };

/** Controlador con los recursos reales del navegador. Se crea una vez; nada se toca hasta `iniciar()`. */
function crearConNavegador(): Controlador {
  return crearControlador({
    fetch: (entrada, init) => fetch(entrada, init),
    hash: () => window.location.hash,
    replaceState: (url) => window.history.replaceState(null, "", url),
    esperar: (ms) => new Promise((resolver) => window.setTimeout(resolver, ms)),
    movimientoReducido: () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  });
}

export function Verificar() {
  const [controlador] = useState(crearConNavegador);
  const pantalla = useSyncExternalStore(controlador.suscribir, controlador.pantalla, () => CARGANDO);
  const titulo = useRef<HTMLHeadingElement>(null);
  const actual = pantalla.tipo + estadoVistaDe(pantalla).estado;
  const previo = useRef(actual);

  useEffect(() => {
    void controlador.iniciar();
  }, [controlador]);

  // Cada cambio de estado mueve el foco al titulo (que es una region aria-live="polite").
  useEffect(() => {
    if (previo.current !== actual) titulo.current?.focus();
    previo.current = actual;
  }, [actual]);

  return (
    <Tarjeta
      pantalla={pantalla}
      tituloRef={titulo}
      alConfirmar={() => void controlador.confirmar()}
      alReintentar={() => void controlador.reintentar()}
    />
  );
}
