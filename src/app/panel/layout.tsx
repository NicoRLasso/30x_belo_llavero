import type { Metadata } from "next";
import { Encabezado } from "@/componentes/panel/Encabezado";
import { TiempoReal } from "@/componentes/panel/TiempoReal";
import { TEXTOS } from "@/entrada/textos";

export const metadata: Metadata = {
  title: "Panel · Belo Llavero (demo)",
};

/**
 * Marco del panel: columna central de 420 a 480 px sobre fondo claro (se lee en
 * media pantalla de un proyector). Las páginas hijas llaman a `exigirDueno()`.
 */
export default function PanelLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex-1 bg-stone-100 px-4 py-6 text-stone-900 sm:py-10">
      <div className="mx-auto flex w-full max-w-[480px] flex-col gap-6 sm:min-w-[420px]">
        <Encabezado />
        <TiempoReal />
        {children}
        <footer className="pb-2 pt-2 text-center text-xs leading-5 text-gris-violeta">{TEXTOS.pieAviso}</footer>
      </div>
    </div>
  );
}
