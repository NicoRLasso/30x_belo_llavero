import type { Metadata } from 'next';
import { probar } from '@/app/acciones-entrada';
import { BotonProbar } from '@/componentes/entrada/BotonProbar';
import { Entrada, varianteDe } from '@/componentes/entrada/Entrada';
import { TEXTOS } from '@/entrada/textos';

export const metadata: Metadata = {
  title: TEXTOS.metaTitulo,
  description: TEXTOS.metaDescripcion,
  robots: { index: false, follow: false },
  openGraph: {
    title: TEXTOS.metaTitulo,
    description: TEXTOS.metaDescripcion,
    type: 'website',
    locale: 'es_CO',
  },
};

/**
 * Página de entrada (S-128). Pública y sin datos de ningún espacio: el espacio
 * se crea solo cuando la persona pulsa el botón. Los parámetros `vencido` y
 * `lleno` únicamente eligen entre textos fijos.
 */
export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ vencido?: string | string[]; lleno?: string | string[] }>;
}) {
  const variante = varianteDe(await searchParams);
  return <Entrada variante={variante} botonProbar={<BotonProbar accion={probar} />} />;
}
