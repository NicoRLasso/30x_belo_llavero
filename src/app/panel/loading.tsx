/** Estado de carga del panel: esqueleto con la forma de la tarjeta de saldo y las llaves. */
export default function CargandoPanel() {
  return (
    <div role="status" aria-live="polite" className="flex animate-pulse flex-col gap-6">
      <span className="sr-only">Cargando tu panel…</span>
      <div className="h-36 rounded-3xl bg-stone-300" />
      <div className="flex flex-col gap-3">
        <div className="h-5 w-24 rounded bg-stone-300" />
        <div className="h-24 rounded-2xl bg-stone-200" />
        <div className="h-24 rounded-2xl bg-stone-200" />
        <div className="h-24 rounded-2xl bg-stone-200" />
      </div>
    </div>
  );
}
