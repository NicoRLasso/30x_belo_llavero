import type { NextConfig } from "next";

/** Cabeceras de seguridad globales. Solo `frame-ancestors` en el CSP: un CSP completo podria romper scripts, estilos o Supabase Realtime. HSTS lo pone Vercel. */
export const cabecerasSeguridad = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

/** Referrer-Policy global: la config pisa a la cabecera del handler, asi que `/api/verificacion/*` (`no-referrer`) y `/verificar` (meta `no-referrer`) quedan fuera. */
export const referrerGlobal = { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" };
export const fuenteReferrerGlobal = "/((?!api/verificacion(?:/|$)|verificar(?:/|$)).*)";

const nextConfig: NextConfig = {
  async headers() {
    return [
      { source: "/:path*", headers: cabecerasSeguridad },
      { source: fuenteReferrerGlobal, headers: [referrerGlobal] },
    ];
  },
  // S-109: la ruta de salud lee public/qr-demo del disco; se fuerza su inclusión en la función.
  outputFileTracingIncludes: {
    "/api/salud/qr": ["./public/qr-demo/**/*"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
