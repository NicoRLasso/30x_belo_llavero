import type { ReactNode } from "react";
import { TEXTOS } from "@/entrada/textos";
import { BotonPausa } from "./BotonPausa";
import { EscenaIsometrica } from "./EscenaIsometrica";
import { GloboApp, GloboChat } from "./GloboCelular";
import { estilos as styles } from "./estilos";
import { HISTORIA } from "./textosHistoria";

/**
 * La escena isométrica contando la historia de la demo en cinco pasos, con dos celulares simulados
 * (la app de quien envía y el chat de quien recibe) que se funden con la ilustración (S-152).
 * Sin propiedades. Se monta en la portada en lugar de `<Escena />`. Es un componente de servidor:
 * la animación es solo CSS y el único JavaScript es el botón de pausa.
 *
 * Alto reservado (sin saltos de diseño): celulares 18,2 em (11 a 13,5 px de fuente) + escena 16:10 +
 * rótulo de 3,6 rem. A 320 px de pantalla (288 px de contenido) mide unos 470 px; a 720 px, unos 770 px.
 */
export function EscenaHistoria(): ReactNode {
  return (
    <div data-escena-historia className={styles.raiz}>
      <div aria-hidden="true" className={styles.globos}>
        <GloboApp />
        <GloboChat />
      </div>

      <figure role="img" aria-label={HISTORIA.alt} className={styles.figura}>
        <EscenaIsometrica className={styles.escenaSvg} />
        <p aria-hidden="true" className={`${styles.etiqueta} ${styles.etiquetaIzq}`}>
          {TEXTOS.escenaAfuera}
        </p>
        <p aria-hidden="true" className={`${styles.etiqueta} ${styles.etiquetaDer}`}>
          {TEXTOS.escenaTienda}
        </p>
      </figure>

      <div className={styles.rotulo}>
        <div className={styles.rotuloCol}>
          <div aria-hidden="true" className={styles.rotuloTexto}>
            {HISTORIA.pasos.map((p, i) => (
              <p key={p.rotulo} className={`${styles.rot} ${styles[`rot${i + 1}`]}`}>
                {p.rotulo}
              </p>
            ))}
          </div>
          <div aria-hidden="true" className={styles.puntos}>
            {HISTORIA.pasos.map((p, i) => (
              <span key={p.rotulo} className={styles.punto}>
                <i className={styles[`punto${i + 1}`]} />
              </span>
            ))}
          </div>
        </div>
        <BotonPausa />
      </div>

      <ol className="sr-only">
        {HISTORIA.pasos.map((p) => (
          <li key={p.rotulo}>{p.lector}</li>
        ))}
      </ol>
    </div>
  );
}
