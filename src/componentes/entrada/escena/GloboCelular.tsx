import type { ReactNode } from "react";
import { estilos as styles } from "./estilos";
import { HISTORIA } from "./textosHistoria";

/**
 * Los dos celulares simulados de la historia (S-152). Son HTML con la fuente del sitio y van
 * `aria-hidden` (el texto para lectores de pantalla vive en la lista `sr-only` de `EscenaHistoria`).
 * Son genéricos: sin logos ni colores de una app real. Solo se anima `transform` y `opacity`.
 */

/** Miniatura de un código QR (genérica, no se puede escanear). */
const QR: readonly string[] = [
  "111.1.111",
  "101...101",
  "111.1.111",
  ".1.11.1.1",
  "1..1.11..",
  ".1.1..1.1",
  "111.11.1.",
  "101.1.1.1",
  "111..11.1",
];

function QrMini(): ReactNode {
  const celdas: string[] = [];
  QR.forEach((fila, y) => {
    for (let x = 0; x < fila.length; x++) if (fila[x] === "1") celdas.push(`M${x} ${y}h1v1h-1z`);
  });
  return (
    <svg viewBox="-0.5 -0.5 10 10" className={styles.qrMini} aria-hidden="true" shapeRendering="crispEdges">
      <path d={celdas.join("")} fill="#111111" />
    </svg>
  );
}

function Cabecera({ titulo, inicial }: { titulo: string; inicial: string }): ReactNode {
  return (
    <div className={styles.cabecera}>
      <span className={styles.avatar}>{inicial}</span>
      {titulo}
    </div>
  );
}

/** Lado izquierdo: el pensamiento de la persona de afuera y, después, la app de quien envía. */
export function GloboApp(): ReactNode {
  const t = HISTORIA.app;
  return (
    <div className={styles.lado}>
      <div className={styles.pensamiento}>
        {HISTORIA.pensamiento}
        <i />
        <i />
        <i />
      </div>
      <div className={styles.izq}>
        <div className={styles.celular}>
          <div className={styles.pantalla}>
            <Cabecera titulo={t.titulo} inicial="C" />
            <div className={styles.cuerpoApp}>
              <div className={styles.tarjeta}>
                <strong>
                  <span className={styles.avatar}>G</span>
                  {t.llave}
                </strong>
                <span className={styles.dato}>{t.cupo}</span>
                <span className={styles.dato}>{t.tope}</span>
              </div>
              <div className={styles.zona}>
                <div className={`${styles.capa} ${styles.capaInvitar}`}>
                  <span className={`${styles.boton} ${styles.invitar}`}>
                    <span>{t.invitar}</span>
                    <i className={`${styles.pulso} ${styles.pulsoInvitar}`} />
                  </span>
                </div>
                <div className={`${styles.capa} ${styles.capaMovs}`}>
                  <span className={styles.titulito}>{t.movimientos}</span>
                  <span className={styles.movimiento}>{t.movimiento}</span>
                  <span className={styles.nota}>{t.nota}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Lado derecho: el chat de quien recibe (aire de Telegram, sin ser de ninguna app real). */
export function GloboChat(): ReactNode {
  const t = HISTORIA.chat;
  return (
    <div className={styles.lado}>
      <div className={styles.der}>
        <div className={styles.celular}>
          <div className={styles.pantalla}>
            <Cabecera titulo={t.titulo} inicial="LL" />
            <div className={styles.hilo}>
              <div className={styles.columna}>
                <p className={`${styles.msg} ${styles.bot} ${styles.m1}`} style={{ margin: 0 }}>
                  {t.bienvenida}
                </p>
                <div className={`${styles.msg} ${styles.yo} ${styles.m2}`}>
                  <QrMini />
                </div>
                <div className={`${styles.msg} ${styles.bot} ${styles.m3}`}>
                  {t.cobro}
                  <span className={`${styles.boton} ${styles.pagar}`}>
                    <span>{t.pagar}</span>
                    <i className={`${styles.pulso} ${styles.pulsoPagar}`} />
                  </span>
                </div>
                <p className={`${styles.msg} ${styles.bot} ${styles.m4}`} style={{ margin: 0 }}>
                  {t.listo}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
