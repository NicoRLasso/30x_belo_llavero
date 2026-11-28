/**
 * Textos de la verificación simulada en el chat (S-166). Texto plano. El token
 * va solo en la URL del botón, nunca en el texto.
 */
import { formatoCop } from '@/dominio/dinero';
import { nombreComercioVisible } from './comercio';

export const TEXTO_BOTON_VERIFICAR = 'Confirmar que soy yo';

export function mensajeVerificacion(montoCop: number, comercio: string): string {
  return (
    `Para pagar ${formatoCop(montoCop)} en ${nombreComercioVisible(comercio)}, confirma que eres tú. ` +
    'Toca el botón: se abre una página y vuelves aquí. El enlace sirve 10 minutos y una sola vez.'
  );
}
