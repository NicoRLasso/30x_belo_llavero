/**
 * Datos de ejemplo de un espacio (S-107).
 *
 * La siembra y el reinicio son funciones SQL atómicas
 * (`supabase/migrations/20261128000300_sembrar.sql`, execute solo para
 * service_role): se llaman con el cliente admin. El identificador del espacio
 * lo decide quien llama a estas funciones a partir de `exigirDueno()`; nada de
 * la petición (cuerpo, query, cabeceras) llega hasta aquí.
 */
import "server-only";
import { z } from "zod";
import { crearClienteAdmin, type ClienteAdmin } from "@/datos/admin";

const Uuid = z.uuid();

/** Lo único que se usa del cliente: `rpc` de las dos funciones de S-107. */
export type ClienteSiembra = {
  rpc(
    funcion: "sembrar_espacio" | "reiniciar_espacio",
    args: Record<string, string | boolean>,
  ): PromiseLike<{ data: unknown; error: { code?: string; message: string } | null }>;
};

/** `tipos-db.ts` (S-106) aún no declara estas funciones: se estrecha el cliente aquí. */
function comoClienteSiembra(cliente: ClienteAdmin): ClienteSiembra {
  return cliente as unknown as ClienteSiembra;
}

export class ErrorSiembra extends Error {
  constructor(
    readonly motivo: "ESPACIO_INEXISTENTE" | "ERROR_SIEMBRA",
    mensaje: string,
  ) {
    super(mensaje);
    this.name = "ErrorSiembra";
  }
}

function traducir(error: { code?: string; message: string }, accion: string): ErrorSiembra {
  if (error.message === "ESPACIO_INEXISTENTE") {
    return new ErrorSiembra("ESPACIO_INEXISTENTE", "El espacio no existe.");
  }
  // Nunca se propaga el mensaje de la base: solo el código.
  return new ErrorSiembra("ERROR_SIEMBRA", `No se pudo ${accion} el espacio (código ${error.code ?? "desconocido"}).`);
}

/** Siembra el espacio (requiere la fila de `espacios`). Si ya estaba sembrado no duplica nada. */
export async function sembrarEspacio(
  duenoId: string,
  cliente: ClienteSiembra = comoClienteSiembra(crearClienteAdmin()),
): Promise<void> {
  const id = Uuid.parse(duenoId);
  const { data, error } = await cliente.rpc("sembrar_espacio", { p_dueno: id });
  if (error) throw traducir(error, "sembrar");
  z.boolean().parse(data);
}

/**
 * Devuelve el espacio al estado inicial. Solo toca el espacio `duenoId`.
 * Con `mantenerVinculo`, Gloria conserva su chat de Telegram y queda activa;
 * el resultado dice si se conservó.
 */
export async function reiniciarEspacio(
  duenoId: string,
  opciones: { mantenerVinculo: boolean },
  cliente: ClienteSiembra = comoClienteSiembra(crearClienteAdmin()),
): Promise<{ vinculoConservado: boolean }> {
  const id = Uuid.parse(duenoId);
  const { data, error } = await cliente.rpc("reiniciar_espacio", {
    p_dueno: id,
    p_mantener_vinculo: opciones.mantenerVinculo,
  });
  if (error) throw traducir(error, "reiniciar");
  return { vinculoConservado: z.boolean().parse(data) };
}
