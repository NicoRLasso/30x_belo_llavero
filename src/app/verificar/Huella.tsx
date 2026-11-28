export type VarianteIcono = "huella" | "visto" | "aviso";

/**
 * Iconos propios en SVG (decorativos). La huella es un dibujo de arcos concentricos hecho para este
 * prototipo; no copia el de ningun fabricante. `leyendo` pulsa la opacidad (quieta con movimiento reducido).
 */
export function Icono({ variante, leyendo = false }: { variante: VarianteIcono; leyendo?: boolean }) {
  const color = variante === "visto" ? "bg-menta text-noche" : "bg-lavanda text-violeta";
  const pulso = leyendo ? "animate-pulse [animation-duration:600ms] motion-reduce:animate-none" : "";
  return (
    <span aria-hidden="true" className={`flex size-20 shrink-0 items-center justify-center rounded-full ${color}`}>
      <svg
        viewBox="0 0 24 24"
        className={`size-11 ${pulso}`}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {variante === "huella" && (
          <>
            <path d="M4.5 10.5a7.5 7.5 0 0 1 15 0v1.5" />
            <path d="M7.5 20.5c.7-1.6 1.2-3.4 1.2-5.3v-3.2a3.3 3.3 0 0 1 6.6 0v3c0 2 .4 3.9 1.3 5.5" />
            <path d="M12 12v3.2c0 1.7-.3 3.2-.9 4.6" />
            <path d="M19.5 14.5c0 2.2.3 4 .9 5.5M4.5 14c0 2.6-.3 4.6-1 6" />
          </>
        )}
        {variante === "visto" && <path d="M5 12.5l4.5 4.5L19 7.5" strokeWidth="2.2" />}
        {variante === "aviso" && (
          <>
            <circle cx="12" cy="12" r="8.5" />
            <path d="M12 7.8v5.2M12 16.3v.1" />
          </>
        )}
      </svg>
    </span>
  );
}
