/**
 * Solicitudes de excepción (S-117): lectura por intento e inserción. Cliente
 * admin (service_role): quien llama ya resolvió la llave por el chat. Las filas
 * se validan con Zod; los errores de base no llevan datos. Aquí no se cambia el
 * estado de una solicitud: resolverla es de S-118 y del dueño.
 */
import 'server-only';
import { z } from 'zod';
import type { MotivoExcepcion } from '@/dominio/tipos';
import type { ClienteAdmin } from './admin';
import type { Json } from './tipos-db';

export class ErrorSolicitudes extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'ErrorSolicitudes';
  }
}

type Db = Pick<ClienteAdmin, 'from'>;

const Uuid = z.uuid();
const MOTIVOS = ['supera_tope', 'supera_cupo', 'categoria_no_permitida', 'sin_categoria', 'max_pagos_dia'] as const;

const EsquemaSolicitud = z.object({
  id: Uuid,
  dueno_id: Uuid,
  llave_id: Uuid,
  intento_id: Uuid,
  motivos_bloqueo: z.array(z.enum(MOTIVOS)),
  motivo_persona: z.string().nullable(),
  borrador: z.json(),
  borrador_origen: z.enum(['ia', 'plantilla']),
  estado: z.enum(['pendiente', 'aprobada_una_vez', 'limite_subido', 'rechazada']),
  resuelta_en: z.string().nullable(),
  creado_en: z.string(),
});

export type Solicitud = z.infer<typeof EsquemaSolicitud>;

export interface NuevaSolicitud {
  duenoId: string;
  llaveId: string;
  intentoId: string;
  motivos: MotivoExcepcion[];
  motivoPersona: string | null;
  borrador: Json;
  origen: 'ia' | 'plantilla';
}

function falloBase(que: string, error: { code?: string | null }): never {
  console.error(`[solicitudes] error de base al ${que}: ${error.code ?? 'sin código'}`);
  throw new ErrorSolicitudes('No se pudo acceder a las solicitudes de excepción.');
}

function validar(dato: unknown): Solicitud {
  const r = EsquemaSolicitud.safeParse(dato);
  if (!r.success) {
    console.error('[solicitudes] fila inválida');
    throw new ErrorSolicitudes('Solicitud de excepción inválida en la base.');
  }
  return r.data;
}

/** Solicitud de ese intento (a lo sumo una), o `null`. Se acota por llave. */
export async function solicitudPorIntento(db: Db, intentoId: string, llaveId: string): Promise<Solicitud | null> {
  if (!Uuid.safeParse(intentoId).success || !Uuid.safeParse(llaveId).success) return null;
  const { data, error } = await db
    .from('solicitudes_excepcion')
    .select('*')
    .eq('intento_id', intentoId)
    .eq('llave_id', llaveId)
    .maybeSingle();
  if (error) falloBase('leer la solicitud', error);
  return data ? validar(data) : null;
}

/**
 * Inserta una solicitud `pendiente`. `'duplicada'` si ya había una para ese
 * intento (restricción única de S-103): es el resultado esperado de un doble toque.
 */
export async function insertarSolicitud(db: Db, n: NuevaSolicitud): Promise<Solicitud | 'duplicada'> {
  const { data, error } = await db
    .from('solicitudes_excepcion')
    .insert({
      dueno_id: n.duenoId,
      llave_id: n.llaveId,
      intento_id: n.intentoId,
      motivos_bloqueo: n.motivos,
      motivo_persona: n.motivoPersona,
      borrador: n.borrador,
      borrador_origen: n.origen,
      estado: 'pendiente',
    })
    .select('*')
    .single();
  if (error) {
    if (error.code === '23505') return 'duplicada';
    falloBase('crear la solicitud', error);
  }
  return validar(data);
}
