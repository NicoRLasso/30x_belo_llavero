/**
 * Panel provisional (S-110a): solo muestra de qué espacio es la sesión.
 * S-119 lo reemplaza.
 */
import { redirect } from "next/navigation";
import { exigirDueno, NoAutorizado } from "@/auth/servidor";

export const dynamic = "force-dynamic";

export default async function Panel() {
  let duenoId: string;
  try {
    ({ duenoId } = await exigirDueno());
  } catch (e) {
    if (e instanceof NoAutorizado) redirect("/");
    throw e;
  }
  return (
    <main className="flex flex-1 items-center justify-center p-8">
      <h1 className="text-2xl font-semibold">Tu espacio: {duenoId.slice(0, 8)}</h1>
    </main>
  );
}
