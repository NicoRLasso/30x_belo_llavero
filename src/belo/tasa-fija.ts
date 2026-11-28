import type { FuenteTasa } from "./gateway";

/** TRM fija y etiquetada (técnico §8). No hay consulta en vivo. */
export const fuenteTasaFija: FuenteTasa = {
  async obtener() {
    return {
      copPorUsd: 3630.89,
      fuente: "TRM del 26-nov-2026 (Superfinanciera vía datos.gov.co), valor fijo",
    };
  },
};
