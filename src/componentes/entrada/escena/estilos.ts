import "./escena.css";

/**
 * Nombres de clase de la animación de la escena (S-152), con la misma forma que un módulo CSS:
 * `estilos.viaje` devuelve "esc-viaje". No se usa un `*.module.css` porque `next.config.ts` manda
 * todo `*.css` por el cargador de Tailwind de Turbopack, que lo trata como CSS global; por eso
 * cada clase de `escena.css` lleva el prefijo `esc-`.
 */
export const estilos: Readonly<Record<string, string>> = new Proxy<Record<string, string>>(
  {},
  { get: (_objetivo, nombre) => (typeof nombre === "string" ? `esc-${nombre}` : undefined) },
);
