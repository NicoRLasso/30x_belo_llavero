/** Encabezado del panel: marca propia (sin logo de Belo; paleta según S-149). El aviso de demo vive solo en el pie del marco (layout). */
export function Encabezado() {
  return (
    <header className="flex flex-col gap-2">
      <div className="flex items-center gap-2.5">
        <span
          aria-hidden="true"
          className="flex size-9 items-center justify-center rounded-xl bg-teal-900 text-teal-50"
        >
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="8" cy="12" r="3.5" />
            <path d="M11.5 12H21M17 12v3M20 12v2" />
          </svg>
        </span>
        <h1 className="text-xl font-semibold tracking-tight">Belo Llavero</h1>
      </div>
    </header>
  );
}
