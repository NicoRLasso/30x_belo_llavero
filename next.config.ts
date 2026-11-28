import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
