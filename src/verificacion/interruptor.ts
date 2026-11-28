/**
 * Interruptor de la verificación simulada (S-166 a S-168).
 *
 * Solo `VERIFICACION_SIMULADA === '1'` la enciende; vacía, sin definir o con
 * cualquier otro valor (`0`, `true`, `yes`…), Pagar confirma directo como
 * siempre. Se lee en cada llamada, nunca al cargar el módulo.
 */
export function verificacionActiva(): boolean {
  return process.env.VERIFICACION_SIMULADA === '1';
}
