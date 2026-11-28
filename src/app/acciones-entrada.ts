"use server";
/**
 * Server Action del botón "Probar" de la página de entrada (S-110a; la página
 * es de S-128). Misma función y mismos límites que `POST /api/espacios`.
 * Next ya rechaza las Server Actions cuyo `Origin` no coincide con el host.
 */
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { crearEspacio } from "@/espacios/crear";

export type ResultadoProbar = { ok: false; motivo: string };

export async function probar(): Promise<ResultadoProbar> {
  const r = await crearEspacio({ headers: await headers() });
  if (!r.ok) {
    if (r.motivo === "LIMITE_IP" || r.motivo === "LIMITE_DIA") redirect("/?lleno=1");
    return { ok: false, motivo: r.motivo };
  }
  redirect("/panel");
}
