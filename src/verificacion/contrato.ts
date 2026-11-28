/**
 * Contrato de las rutas de verificación (S-167) que consume la página
 * `/verificar` (S-168). Solo tipos: sin `server-only`, para que lo importe el
 * cliente. Los estados sin datos no llevan nada del intento.
 */
export type RespuestaEstado =
  | { estado: 'listo'; comercio: string; ciudad: string; montoCop: number; dueno: string; venceEn: string }
  | { estado: 'ya_pagado' | 'vencido' | 'cancelado' | 'invalido' | 'desactivado' };

export type RespuestaConfirmar =
  | { estado: 'pagado'; comercio: string; montoCop: number }
  | { estado: 'recotizado'; comercio: string; montoCop: number }
  | { estado: 'ya_pagado' | 'vencido' | 'cancelado' | 'no_permitido' | 'invalido' | 'desactivado' | 'error' };
