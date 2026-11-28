import type { Categoria } from "./tipos";

// Tabla nuestra, sin IA. Significados confirmados en adenda §12 (ISO 18245).
// Agrupar 5462 (panaderías) y 5499 (tiendas de conveniencia y mercados
// especializados) en `mercado` es una decisión de producto nuestra, no del
// estándar: la tienda de barrio cae en 5411 o 5499.
const TABLA_MCC: Readonly<Record<string, Categoria>> = {
  "5411": "mercado",
  "5499": "mercado",
  "5462": "mercado",
  "5912": "salud",
  "8062": "salud",
  "8011": "salud",
  "4900": "servicios",
  "4814": "servicios",
  "4111": "transporte",
  "4121": "transporte",
  "5812": "restaurantes",
  "5814": "restaurantes",
  "5921": "licores",
  "7995": "apuestas",
};

export function categoriaDeMcc(mcc: string): Categoria {
  const codigo = mcc.trim();
  if (!/^\d{4}$/.test(codigo)) return "sin_categoria";
  return TABLA_MCC[codigo] ?? "otros";
}
