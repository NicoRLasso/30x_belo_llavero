import Link from "next/link";
import { crearClienteSesion, exigirDueno } from "@/auth/servidor";
import { AbrirComoGloria } from "./AbrirComoGloria";

/**
 * Recuadro "Pruébalo tú" (S-120). Se ve solo mientras la llave de Gloria no
 * tenga chat de Telegram vinculado; con chat (o si algo falla al leer) no
 * pinta nada y la sección del panel queda oculta. Lee por RLS con la sesión.
 */
export async function PruebaloTu() {
  let llaveId: string | null = null;
  try {
    const { duenoId } = await exigirDueno();
    const { data, error } = await (await crearClienteSesion())
      .from("llaves")
      .select("id, telegram_chat_id")
      .eq("dueno_id", duenoId)
      .eq("nombre", "Gloria")
      .order("creado_en", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (!error && data && data.telegram_chat_id === null) llaveId = data.id;
  } catch {
    return null;
  }
  if (!llaveId) return null;

  return (
    <section aria-labelledby="titulo-pruebalo" className="rounded-2xl border border-marca-200 bg-marca-50 p-5 shadow-suave">
      <span aria-hidden="true" className="mb-2 block h-1 w-10 rounded-full bg-menta" />
      <h2 id="titulo-pruebalo" className="text-base font-semibold text-marca-950">
        Pruébalo tú en tres pasos
      </h2>
      <p className="mt-1 text-sm text-gris-violeta">Este es el panel de Camilo, el dueño. Tú haces de Gloria, su mamá.</p>
      <ol className="mt-4 flex flex-col gap-4">
        <li className="flex gap-3">
          <Numero n={1} />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <p className="text-sm text-marca-950">Abre el bot como Gloria.</p>
            <AbrirComoGloria llaveId={llaveId} />
          </div>
        </li>
        <li className="flex gap-3">
          <Numero n={2} />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <p className="text-sm text-marca-950">Mándale la foto de un QR de muestra, o copia su código y pégalo.</p>
            <Link
              href="/demo/qr"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 w-fit items-center rounded-full border border-marca-600 bg-white px-4 py-2 text-sm font-semibold text-marca-800 hover:bg-marca-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca-600"
            >
              Ver QR de muestra
            </Link>
          </div>
        </li>
        <li className="flex gap-3">
          <Numero n={3} />
          <p className="min-w-0 flex-1 text-sm text-marca-950">
            Confirma el pago en el chat y mira cómo aparece aquí, en el panel de Camilo.
          </p>
        </li>
      </ol>
    </section>
  );
}

function Numero({ n }: { n: number }) {
  return (
    <span
      aria-hidden="true"
      className="flex size-7 shrink-0 items-center justify-center rounded-full bg-marca-600 text-sm font-semibold text-white"
    >
      {n}
    </span>
  );
}
