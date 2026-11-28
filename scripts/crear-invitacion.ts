/**
 * `pnpm demo:invitacion -- --espacio <uuid> [--solo-token]` (S-113): crea la
 * invitación de la llave "Gloria" de ese espacio. Sin opciones imprime el enlace
 * y el token; con `--solo-token` imprime solo el token, en una línea, para usarlo
 * en `$(…)` con `pnpm simular:update -- --start`. Es una herramienta de demo
 * para el orquestador o el verificador: el token solo se ve aquí, una vez.
 */
import { parseArgs } from "node:util";
import { z } from "zod";
import { crearClienteAdmin } from "@/datos/admin";
import { crearInvitacion } from "@/vinculacion/invitaciones";

const USO = "Uso: pnpm demo:invitacion -- --espacio <uuid> [--solo-token]";

function salir(mensaje: string): never {
  console.error(mensaje);
  process.exit(1);
}

function argumentos() {
  const args = process.argv.slice(2).filter((a, i) => !(i === 0 && a === "--"));
  try {
    return parseArgs({
      args,
      strict: true,
      allowPositionals: false,
      options: { espacio: { type: "string" }, "solo-token": { type: "boolean", default: false } },
    }).values;
  } catch {
    salir(USO);
  }
}

async function main(): Promise<void> {
  const v = argumentos();
  const espacio = z.uuid().safeParse(v.espacio);
  if (!espacio.success) salir(USO);

  const { data: llaves, error } = await crearClienteAdmin()
    .from("llaves")
    .select("id")
    .eq("dueno_id", espacio.data)
    .eq("nombre", "Gloria")
    .limit(1);
  const llaveId = llaves?.[0]?.id;
  if (error || !llaveId) salir("No se encontró la llave Gloria en ese espacio.");

  const { enlace, expiraEn } = await crearInvitacion({ duenoId: espacio.data, llaveId });
  const token = new URL(enlace).searchParams.get("start") ?? "";
  if (v["solo-token"]) {
    console.log(token);
    return;
  }
  console.log(`ENLACE=${enlace}`);
  console.log(`TOKEN=${token}`);
  console.log(`VENCE=${expiraEn}`);
}

main().catch((e: unknown) => {
  salir(e instanceof Error && e.name === "ErrorInvitacion" ? e.message : "Error al crear la invitación.");
});
