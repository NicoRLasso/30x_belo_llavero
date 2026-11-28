/**
 * Tipos de la solicitud de excepción (S-117, S-125). Módulo neutral: solo tipos,
 * sin importar telegram, belo ni excepciones, para que `src/ia` los use sin
 * alcanzar el dinero ni el chat (S-126).
 */
import type { Categoria, MotivoExcepcion, Periodo } from '@/dominio/tipos';

export interface ContextoSolicitud {
  nombrePersona: string;
  nombreDueno: string;
  comercio: string;
  ciudad: string;
  categoria: Categoria;
  montoCop: number;
  motivos: MotivoExcepcion[];
  gastadoPeriodoCop: number;
  cupoCop: number;
  topePagoCop: number;
  periodo: Periodo;
  comercioNuevo: boolean;
  motivoPersona: string | null;
  /** monto − tope (o gastado + monto − cupo), calculado por el código; 0 si no aplica. */
  excesoCop: number;
}

export interface Borrador {
  resumen: string;
  opciones: { unaVez: string; subirLimite: string | null; rechazar: string };
}
