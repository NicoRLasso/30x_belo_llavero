/**
 * S-168: logica del cliente de /verificar, sin React ni navegador. `fetch`, `location.hash`,
 * `history.replaceState` y el reloj se inyectan, asi se prueba en Node con dobles.
 *
 * - El token se lee del fragmento y se quita de la barra de direcciones de inmediato; vive solo
 *   en esta variable (memoria). Sin cookies ni almacenamiento del navegador.
 * - La confirmacion sale DESPUES de la lectura simulada y una sola vez: desde el toque la
 *   pantalla pasa a "leyendo" de forma sincrona, asi que un segundo toque no hace nada.
 */
import { pedirConfirmacion, pedirEstado, type FetchLike } from "./api";
import type { RespuestaConfirmar, RespuestaEstado } from "./contrato-provisional";
import type { EstadoVista } from "./vista";

export const RUTA_PAGINA = "/verificar";
export const LECTURA_MS = 1200;
export const LECTURA_REDUCIDA_MS = 600;
const FORMATO_TOKEN = /^[A-Za-z0-9_-]{43}$/;

export type DatosListo = { comercio: string; ciudad: string; montoCop: number; dueno: string };

export type Pantalla =
  | { tipo: "cargando" }
  /** `recotizado`: el servidor actualizo la cotizacion; el boton vuelve y el siguiente toque paga. */
  | { tipo: "listo"; datos: DatosListo; recotizado: boolean }
  /** `enviando`: la animacion termino y la peticion va en camino (se muestra el visto bueno). */
  | { tipo: "leyendo"; enviando: boolean }
  | { tipo: "sin_enlace" }
  | { tipo: "final"; respuesta: Exclude<RespuestaEstado | RespuestaConfirmar, { estado: "listo" | "recotizado" }> }
  | { tipo: "pagado"; comercio: string; montoCop: number }
  | { tipo: "error"; reintento: "consulta" | "confirmacion" };

export type Dependencias = {
  fetch: FetchLike;
  /** `location.hash` tal cual (con "#"). */
  hash: () => string;
  /** `history.replaceState(null, "", url)`. */
  replaceState: (url: string) => void;
  esperar: (ms: number) => Promise<void>;
  movimientoReducido: () => boolean;
};

export type Controlador = {
  pantalla: () => Pantalla;
  suscribir: (aviso: () => void) => () => void;
  /** Lee el token, lo quita de la URL y consulta el estado. Idempotente. */
  iniciar: () => Promise<void>;
  /** Toque en "Confirmar con huella o Face ID". */
  confirmar: () => Promise<void>;
  /** Toque en "Intentar de nuevo". */
  reintentar: () => Promise<void>;
};

/** Lo que `vistaDe` necesita para pintar la pantalla actual. */
export function estadoVistaDe(p: Pantalla, confirmando = false): EstadoVista {
  switch (p.tipo) {
    case "cargando":
      return { estado: "cargando" };
    case "listo":
      return p.recotizado
        ? { estado: "recotizado", comercio: p.datos.comercio, montoCop: p.datos.montoCop }
        : { estado: "listo", ...p.datos, venceEn: "" };
    case "leyendo":
      return { estado: "leyendo", confirmando };
    case "sin_enlace":
      return { estado: "sin_enlace" };
    case "pagado":
      return { estado: "pagado", comercio: p.comercio, montoCop: p.montoCop };
    case "final":
      return p.respuesta;
    case "error":
      return { estado: "error" };
  }
}

export function crearControlador(deps: Dependencias): Controlador {
  let pantalla: Pantalla = { tipo: "cargando" };
  let token: string | null = null;
  let datos: DatosListo | null = null;
  let iniciado = false;
  let sinFragmento = false;
  const oyentes = new Set<() => void>();

  function poner(nueva: Pantalla): void {
    pantalla = nueva;
    for (const aviso of oyentes) aviso();
  }

  async function consultar(): Promise<void> {
    if (token === null) {
      poner(sinFragmento ? { tipo: "sin_enlace" } : { tipo: "final", respuesta: { estado: "invalido" } });
      return;
    }
    poner({ tipo: "cargando" });
    const r = await pedirEstado(token, deps.fetch);
    if (r === null) {
      poner({ tipo: "error", reintento: "consulta" });
    } else if (r.estado === "listo") {
      datos = { comercio: r.comercio, ciudad: r.ciudad, montoCop: r.montoCop, dueno: r.dueno };
      poner({ tipo: "listo", datos, recotizado: false });
    } else {
      poner({ tipo: "final", respuesta: r });
    }
  }

  async function pagar(): Promise<void> {
    if (token === null) return;
    poner({ tipo: "leyendo", enviando: false });
    await deps.esperar(deps.movimientoReducido() ? LECTURA_REDUCIDA_MS : LECTURA_MS);
    poner({ tipo: "leyendo", enviando: true });
    const r = await pedirConfirmacion(token, deps.fetch);
    if (r === null || r.estado === "error") {
      poner({ tipo: "error", reintento: "confirmacion" });
    } else if (r.estado === "pagado") {
      poner({ tipo: "pagado", comercio: r.comercio, montoCop: r.montoCop });
    } else if (r.estado === "recotizado") {
      datos = { comercio: r.comercio, ciudad: datos?.ciudad ?? "", montoCop: r.montoCop, dueno: datos?.dueno ?? "" };
      poner({ tipo: "listo", datos, recotizado: true });
    } else {
      poner({ tipo: "final", respuesta: r });
    }
  }

  return {
    pantalla: () => pantalla,
    suscribir(aviso) {
      oyentes.add(aviso);
      return () => {
        oyentes.delete(aviso);
      };
    },
    async iniciar() {
      if (iniciado) return;
      iniciado = true;
      const crudo = deps.hash().replace(/^#/, "");
      // Fuera de la barra de direcciones antes de cualquier peticion: una captura o "copiar enlace" no lo lleva.
      if (crudo !== "") deps.replaceState(RUTA_PAGINA);
      sinFragmento = crudo === "";
      token = FORMATO_TOKEN.test(crudo) ? crudo : null;
      await consultar();
    },
    async confirmar() {
      // Solo desde "listo": una vez en "leyendo" (cambio sincrono) los toques siguientes no hacen nada.
      if (pantalla.tipo !== "listo") return;
      await pagar();
    },
    async reintentar() {
      if (pantalla.tipo !== "error") return;
      if (pantalla.reintento === "consulta") await consultar();
      else await pagar();
    },
  };
}
