/**
 * Datos de ejemplo de un espacio. STUB de S-110a: solo inserta la fila de
 * `duenos`. S-107 lo reemplaza por la llamada a `sembrar_espacio` (y añade
 * `reiniciarEspacio`).
 */
import "server-only";
import { crearClienteAdmin, type ClienteAdmin } from "@/datos/admin";

export async function sembrarEspacio(
  duenoId: string,
  cliente: ClienteAdmin = crearClienteAdmin(),
): Promise<void> {
  const { error } = await cliente
    .from("duenos")
    .insert({ id: duenoId, nombre: "Camilo Ríos", ciudad: "Houston", pais: "EE. UU." });
  if (error) throw new Error(`No se pudo sembrar el espacio (código ${error.code}).`);
}
