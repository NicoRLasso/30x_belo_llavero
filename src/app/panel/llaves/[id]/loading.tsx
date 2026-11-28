export default function CargandoLlave() {
  return (
    <main aria-busy="true" aria-label="Cargando la llave" className="flex animate-pulse flex-col gap-5">
      <div className="h-4 w-32 rounded bg-stone-300" />
      <div className="h-8 w-48 rounded bg-stone-300" />
      <div className="h-14 rounded-2xl bg-stone-300" />
      <div className="h-32 rounded-2xl bg-stone-200" />
      <div className="h-96 rounded-2xl bg-stone-200" />
    </main>
  );
}
