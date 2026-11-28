/**
 * Punto de entrada de Belo en el servidor (S-106): el gateway simulado de
 * S-105 con el almacén de Supabase, la TRM fija etiquetada y el spread de
 * BELO_SPREAD_ILUSTRATIVO. Los pagos van por la función SQL atómica.
 */
import "server-only";
import { crearClienteAdmin } from "@/datos/admin";
import type { BeloGateway } from "./gateway";
import { crearBeloSimulado } from "./simulado";
import { crearAlmacenSupabase, ejecutarPagoAtomico, type ClienteBelo } from "./supabase";
import { fuenteTasaFija } from "./tasa-fija";

/** Arma el gateway sobre un cliente dado (también para pruebas). */
export function crearBeloSupabase(cliente: ClienteBelo): BeloGateway {
  const base = crearBeloSimulado({
    almacen: crearAlmacenSupabase(cliente),
    fuenteTasa: fuenteTasaFija,
    // spread: sin valor explícito, crearBeloSimulado lee BELO_SPREAD_ILUSTRATIVO.
  });
  return {
    ...base,
    pagos: { ejecutar: (p) => ejecutarPagoAtomico(cliente, p) },
  };
}

let gateway: BeloGateway | null = null;

/** Gateway de Belo del servidor, creado la primera vez que se pide. */
export function obtenerBelo(): BeloGateway {
  gateway ??= crearBeloSupabase(crearClienteAdmin());
  return gateway;
}
