/**
 * Textos cuando la persona escribe el valor a mano (S-133). Nunca sugieren un
 * valor ("¿quisiste decir 18.000?"): solo piden escribirlo de nuevo.
 */
import type { MotivoMontoEscrito } from '@/dominio/monto-escrito';

// Copia del mismo texto que `plantillas/pago.ts`: S-132 borra allá estas dos constantes.
export const MENSAJE_MONTO_INVALIDO =
  'No entendí el monto. Escríbelo solo con números, por ejemplo 12500 o 12.500.';
export const MENSAJE_MONTO_ABANDONADO =
  'No pude entender el monto. Manda de nuevo la foto o el código del QR para empezar otra vez.';

const GENERAL = 'No estoy seguro del valor. Escríbelo con números, por ejemplo 18500 o 18 mil.';

export function mensajeMontoNoEntendido(motivo: MotivoMontoEscrito): string {
  switch (motivo) {
    case 'en_palabras':
      return 'Escríbelo con números, por ejemplo 18500 o 18 mil.';
    case 'otra_moneda':
      return 'El valor va en pesos. Escríbelo con números, por ejemplo 18500.';
    case 'bajo_minimo':
      return 'El valor mínimo es $1.000. Escribe el valor completo, por ejemplo 18500 o 18 mil.';
    case 'muy_alto':
      return 'Ese valor es demasiado alto para un pago. Revísalo y escríbelo otra vez.';
    case 'sin_numero':
    case 'varios_numeros':
    case 'decimales':
      return GENERAL;
  }
}
