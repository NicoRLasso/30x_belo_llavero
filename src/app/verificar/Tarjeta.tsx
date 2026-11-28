import { Fragment, type Ref } from "react";
import type { Pantalla } from "./controlador";
import { estadoVistaDe } from "./controlador";
import { Icono, type VarianteIcono } from "./Huella";
import { LINEA_DEMO, TEXTO_BOTON, TEXTO_REINTENTAR, vistaDe, type Vista } from "./vista";

const FOCO = "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-menta";
const BOTON =
  "flex h-14 w-full items-center justify-center rounded-tarjeta bg-violeta px-6 text-base font-semibold text-white " +
  `transition-opacity disabled:cursor-not-allowed disabled:opacity-70 ${FOCO}`;

function iconoDe(p: Pantalla): { variante: VarianteIcono; leyendo: boolean } {
  switch (p.tipo) {
    case "cargando":
      return { variante: "huella", leyendo: true };
    case "listo":
      return { variante: "huella", leyendo: false };
    case "leyendo":
      // Huella con pulso mientras no haya respuesta; el visto verde solo existe con `pagado`.
      return { variante: "huella", leyendo: true };
    case "sin_enlace":
      return { variante: "aviso", leyendo: false };
    case "pagado":
      return { variante: "visto", leyendo: false };
    case "final":
    case "error":
      return { variante: "aviso", leyendo: false };
  }
}

/** Resalta los montos ("$35.000") en blanco y grandes; el resto del texto no cambia. */
function ConMontos({ texto }: { texto: string }) {
  return (
    <>
      {texto.split(/(\$[\d.]+)/).map((trozo, i) =>
        /^\$[\d.]+$/.test(trozo) ? (
          <strong key={i} className="whitespace-nowrap text-2xl font-bold text-titular">
            {trozo}
          </strong>
        ) : (
          <Fragment key={i}>{trozo}</Fragment>
        ),
      )}
    </>
  );
}

function Cuerpo({ vista }: { vista: Vista }) {
  return (
    <>
      {vista.cuerpo.map((linea, i) => (
        <p key={i} className={i === 0 ? "text-base leading-relaxed text-texto" : "text-sm leading-relaxed text-texto-suave"}>
          <ConMontos texto={linea} />
        </p>
      ))}
    </>
  );
}

/** Presentacion pura de la pantalla actual: sin estado ni efectos (se prueba con renderToStaticMarkup). */
export function Tarjeta({
  pantalla,
  tituloRef,
  alConfirmar,
  alReintentar,
  confirmando = false,
}: {
  pantalla: Pantalla;
  tituloRef?: Ref<HTMLHeadingElement>;
  alConfirmar?: () => void;
  alReintentar?: () => void;
  /** Pasaron ~1,5 s en `leyendo`: el titulo dice "Confirmando el pago…". */
  confirmando?: boolean;
}) {
  const vista = vistaDe(estadoVistaDe(pantalla, confirmando));
  const icono = iconoDe(pantalla);
  const ocupado = pantalla.tipo === "leyendo";
  return (
    <main className="flex min-h-dvh items-center justify-center bg-noche p-4 font-marca text-texto">
      <div className="flex w-full max-w-[420px] flex-col gap-6">
        <section
          aria-busy={pantalla.tipo === "cargando" || ocupado}
          className="flex flex-col items-center gap-6 rounded-tarjeta border border-lavanda/30 bg-carbon p-6 text-center sm:p-8"
        >
          <Icono variante={icono.variante} leyendo={icono.leyendo} />
          <div className="flex flex-col items-center gap-3">
            <h1
              ref={tituloRef}
              tabIndex={-1}
              aria-live="polite"
              className={`text-2xl font-bold leading-tight text-titular outline-none ${FOCO}`}
            >
              {vista.titulo}
            </h1>
            <Cuerpo vista={vista} />
          </div>
          {vista.accion === "confirmar" || vista.accion === "leyendo" ? (
            <button type="button" className={BOTON} disabled={ocupado} onClick={alConfirmar}>
              {TEXTO_BOTON}
            </button>
          ) : null}
          {vista.accion === "reintentar" ? (
            <button type="button" className={BOTON} onClick={alReintentar}>
              {TEXTO_REINTENTAR}
            </button>
          ) : null}
        </section>
        <p className="px-2 text-center text-xs leading-relaxed text-texto-suave">{LINEA_DEMO}</p>
      </div>
    </main>
  );
}
