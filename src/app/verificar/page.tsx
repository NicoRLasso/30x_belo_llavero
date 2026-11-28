import type { Metadata } from "next";
import { Verificar } from "./Verificar";

// El servidor no lee el token ni ningun dato: el token viaja en el fragmento (#...) y solo lo ve el navegador.
export const metadata: Metadata = {
  title: "Confirma que eres tú · Belo Llavero",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function PaginaVerificar() {
  return <Verificar />;
}
