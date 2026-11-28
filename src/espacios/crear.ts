/**
 * Creación de un espacio de prueba (S-110a).
 *
 * Una sola función para las dos entradas (Server Action `probar()` y
 * `POST /api/espacios`), con los mismos límites: S-110b los añade en
 * `antesDeCrear`. El espacio es el `auth.uid()` de una sesión anónima nueva;
 * nada de la petición (cuerpo, cabeceras, parámetros) elige el `dueno_id`.
 */
import "server-only";
import { z } from "zod";
import { crearClienteAdmin } from "@/datos/admin";
import { crearClienteSesion } from "@/auth/servidor";
import { sembrarEspacio } from "@/demo/espacio";
import { crearAntesDeCrear, depsLimitesReales, ErrorLimite, insertarEspacioLimitado } from "./limites";

/** Lo único que la creación mira de la petición (S-110b: IP para el límite). */
export type PeticionCreacion = { headers: Pick<Headers, "get"> };

export type ResultadoAntes =
  | { ok: true; ipHash: string | null }
  | { ok: false; motivo: string; estadoHttp: number };

export type MotivoError = "ERROR_CONFIGURACION" | "ERROR_AUTH" | "ERROR_ESPACIO" | "ERROR_SIEMBRA";

export type ResultadoCreacion =
  | { ok: true; duenoId: string }
  | { ok: false; motivo: string; estadoHttp: number };

export const DURACION_ESPACIO_MS = 72 * 60 * 60 * 1000;

/**
 * Gancho de S-110b: `ip_hash` con sal, límites por IP y por día (429) y
 * limpieza perezosa de espacios vencidos. Ver `limites.ts`.
 */
export async function antesDeCrear(peticion: PeticionCreacion): Promise<ResultadoAntes> {
  return crearAntesDeCrear(depsLimitesReales())(peticion);
}

export type DepsCreacion = {
  antesDeCrear: (peticion: PeticionCreacion) => Promise<ResultadoAntes>;
  /** Inicia la sesión anónima (escribe las cookies) y devuelve su `auth.uid()`. */
  iniciarAnonimo: () => Promise<string>;
  insertarEspacio: (fila: { dueno_id: string; expira_en: string; ip_hash: string | null }) => Promise<void>;
  sembrar: (duenoId: string) => Promise<void>;
  borrarUsuario: (duenoId: string) => Promise<void>;
  ahora: () => Date;
  log: (mensaje: string) => void;
};

class ErrorPaso extends Error {
  constructor(
    readonly motivo: MotivoError,
    mensaje: string,
  ) {
    super(mensaje);
    this.name = "ErrorPaso";
  }
}

const UsuarioAnonimo = z.object({ id: z.uuid(), is_anonymous: z.literal(true) });

export function depsReales(): DepsCreacion {
  return {
    antesDeCrear,
    async iniciarAnonimo() {
      const cliente = await crearClienteSesion();
      const { data, error } = await cliente.auth.signInAnonymously();
      if (error) throw new ErrorPaso("ERROR_AUTH", `Inicio anónimo rechazado (${error.code ?? error.status ?? "sin código"}): ${error.message}`);
      const usuario = UsuarioAnonimo.safeParse(data.user);
      if (!usuario.success || !data.session) throw new ErrorPaso("ERROR_AUTH", "El inicio anónimo no devolvió un usuario anónimo con sesión.");
      return usuario.data.id;
    },
    async insertarEspacio(fila) {
      try {
        await insertarEspacioLimitado(fila, new Date());
      } catch (e) {
        if (e instanceof ErrorLimite) throw e;
        throw new ErrorPaso("ERROR_ESPACIO", e instanceof Error ? e.message : "No se pudo crear la fila de espacios.");
      }
    },
    sembrar: (duenoId) => sembrarEspacio(duenoId),
    async borrarUsuario(duenoId) {
      const { error } = await crearClienteAdmin().auth.admin.deleteUser(duenoId);
      if (error) throw new Error(`No se pudo borrar el usuario anónimo (${error.code ?? error.status ?? "sin código"}).`);
    },
    ahora: () => new Date(),
    log: (mensaje) => console.error(`[espacios] ${mensaje}`),
  };
}

function motivoDe(e: unknown, porDefecto: MotivoError): { motivo: MotivoError; mensaje: string } {
  if (e instanceof ErrorPaso) return { motivo: e.motivo, mensaje: e.message };
  if (e instanceof ErrorLimite) return { motivo: "ERROR_ESPACIO", mensaje: e.motivo };
  if (e instanceof Error && e.name === "ErrorConfiguracionSupabase") return { motivo: "ERROR_CONFIGURACION", mensaje: e.message };
  return { motivo: porDefecto, mensaje: e instanceof Error ? e.message : "error desconocido" };
}

/**
 * Crea el espacio: gancho de límites, sesión anónima, fila de `espacios` con
 * caducidad a 72 h y siembra. Si falla la fila o la siembra, borra el usuario
 * anónimo (la cascada de S-103 se lleva lo que hubiera) y devuelve el error.
 */
export async function crearEspacio(
  peticion: PeticionCreacion,
  deps: DepsCreacion = depsReales(),
): Promise<ResultadoCreacion> {
  const previo = await deps.antesDeCrear(peticion);
  if (!previo.ok) return previo;

  let duenoId: string;
  try {
    duenoId = await deps.iniciarAnonimo();
  } catch (e) {
    const { motivo, mensaje } = motivoDe(e, "ERROR_AUTH");
    deps.log(mensaje);
    return { ok: false, motivo, estadoHttp: 503 };
  }

  try {
    const ahora = deps.ahora();
    await deps.insertarEspacio({
      dueno_id: duenoId,
      expira_en: new Date(ahora.getTime() + DURACION_ESPACIO_MS).toISOString(),
      ip_hash: previo.ipHash,
    });
    try {
      await deps.sembrar(duenoId);
    } catch (e) {
      throw new ErrorPaso("ERROR_SIEMBRA", motivoDe(e, "ERROR_SIEMBRA").mensaje);
    }
  } catch (e) {
    const { motivo, mensaje } = motivoDe(e, "ERROR_ESPACIO");
    if (!(e instanceof ErrorLimite)) deps.log(mensaje);
    try {
      await deps.borrarUsuario(duenoId);
    } catch (eBorrado) {
      deps.log(motivoDe(eBorrado, "ERROR_ESPACIO").mensaje);
    }
    // Perdió la carrera por el último cupo: el límite se aplica igual que en la comprobación previa.
    if (e instanceof ErrorLimite) return { ok: false, motivo: e.motivo, estadoHttp: 429 };
    return { ok: false, motivo, estadoHttp: 500 };
  }

  return { ok: true, duenoId };
}

/**
 * `POST /api/espacios`: sin cabecera `Origin` (curl, scripts) se acepta; si
 * viene, debe ser exactamente el origen de `APP_URL`.
 */
export function origenPermitido(origen: string | null, appUrl: string): boolean {
  if (origen === null) return true;
  let esperado: string;
  try {
    esperado = new URL(appUrl).origin;
  } catch {
    return false;
  }
  return origen === esperado;
}
