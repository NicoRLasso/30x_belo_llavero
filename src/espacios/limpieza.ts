/**
 * Limpieza perezosa de espacios vencidos (S-110b). Sin cron: se ejecuta cada
 * vez que se crea un espacio y borra como máximo `MAX_LIMPIEZA` usuarios.
 *
 * Seguridad: los candidatos salen solo de la base (`expira_en < ahora`), nunca
 * de la petición, así que un visitante no puede apuntar a otro espacio. Solo se
 * borra un usuario si `auth.users.is_anonymous` es `true`; ante cualquier duda
 * (error, usuario inexistente, no anónimo) no se borra. Borrar el usuario
 * arrastra el espacio entero por la cascada de S-103.
 */
import "server-only";
import { crearClienteAdmin } from "@/datos/admin";

export const MAX_LIMPIEZA = 20;

export interface AlmacenLimpieza {
  /** Ids de dueños con `expira_en < ahora`, los más viejos primero, hasta `max`. */
  vencidos(ahora: Date, max: number): Promise<string[]>;
  /** `true` solo si el usuario existe y `is_anonymous` es exactamente `true`. */
  esAnonimo(duenoId: string): Promise<boolean>;
  borrarUsuario(duenoId: string): Promise<void>;
}

export type ResultadoLimpieza = { borrados: number; omitidos: number; fallidos: number };

export async function limpiarVencidos(args: {
  almacen: AlmacenLimpieza;
  ahora: Date;
  max?: number;
  log: (mensaje: string) => void;
}): Promise<ResultadoLimpieza> {
  const { almacen, ahora, log } = args;
  const max = args.max ?? MAX_LIMPIEZA;
  const resultado: ResultadoLimpieza = { borrados: 0, omitidos: 0, fallidos: 0 };
  let candidatos: string[];
  try {
    candidatos = (await almacen.vencidos(ahora, max)).slice(0, max);
  } catch {
    log("Limpieza: no se pudo leer la lista de espacios vencidos.");
    return resultado;
  }
  await Promise.all(
    candidatos.map(async (id) => {
      try {
        if (!(await almacen.esAnonimo(id))) {
          resultado.omitidos += 1;
          return;
        }
        await almacen.borrarUsuario(id);
        resultado.borrados += 1;
      } catch {
        resultado.fallidos += 1;
      }
    }),
  );
  if (resultado.fallidos > 0) log(`Limpieza: ${resultado.fallidos} borrado(s) fallaron; se reintentan en la próxima creación.`);
  return resultado;
}

export function almacenLimpiezaReal(): AlmacenLimpieza {
  const admin = crearClienteAdmin();
  return {
    async vencidos(ahora, max) {
      const { data, error } = await admin
        .from("espacios")
        .select("dueno_id")
        .lt("expira_en", ahora.toISOString())
        .order("expira_en", { ascending: true })
        .limit(max);
      if (error) throw new Error(`lectura de vencidos (código ${error.code})`);
      return data.map((f) => f.dueno_id);
    },
    async esAnonimo(duenoId) {
      const { data, error } = await admin.auth.admin.getUserById(duenoId);
      if (error) throw new Error("lectura de usuario");
      return data.user.is_anonymous === true;
    },
    async borrarUsuario(duenoId) {
      const { error } = await admin.auth.admin.deleteUser(duenoId);
      if (error) throw new Error("borrado de usuario");
    },
  };
}
