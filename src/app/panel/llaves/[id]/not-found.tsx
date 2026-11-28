import Link from "next/link";

export default function LlaveNoEncontrada() {
  return (
    <main className="rounded-2xl border border-stone-300 bg-white p-5">
      <h2 className="text-base font-semibold">No encontramos esa llave</h2>
      <p className="mt-1 text-sm text-stone-600">Puede que ya no exista en tu espacio de prueba.</p>
      <Link
        href="/panel"
        className="mt-3 inline-block rounded-xl bg-teal-900 px-4 py-2 text-sm font-medium text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
      >
        Volver al panel
      </Link>
    </main>
  );
}
