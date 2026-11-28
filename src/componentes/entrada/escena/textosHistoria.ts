/**
 * Textos de la historia animada (S-152). Los celulares de la escena son genéricos: nada de
 * logos, colores ni interfaz de una app real. Cifras de la demo: $800.000, $150.000, $428.000, $35.000.
 */
export const HISTORIA = {
  alt: 'Historia en cinco pasos sobre una ilustración isométrica: Camilo, en otro país y de noche, piensa que tiene que enviarle plata a su mamá. En su app crea una llave para Gloria con cupo de $800.000 al mes y tope de $150.000 por pago, y la invita; la llave viaja por una línea de plata hasta una tienda de barrio en Colombia. A Gloria le llega la invitación al chat. Ella manda la foto del QR de la tienda, el chat responde con el cobro de $35.000 y ella toca Pagar. Aparece el visto bueno, el tendero levanta el brazo y Camilo ve el movimiento en su app.',
  pensamiento: 'Tengo que enviarle plata a mi mamá.',
  app: {
    titulo: 'Mis llaves',
    llave: 'Llave de Gloria',
    cupo: 'Cupo $800.000 al mes',
    tope: 'Tope $150.000 por pago',
    invitar: 'Invitar',
    movimientos: 'Movimientos',
    movimiento: 'Tienda Don Jose · $35.000',
    nota: 'El resto sigue en dólares digitales',
  },
  chat: {
    titulo: 'Chat de la llave',
    bienvenida: 'Hola, Gloria. Camilo te dio una llave. Tienes $428.000 disponibles este mes.',
    cobro: 'Tienda Don Jose · $35.000',
    pagar: 'Pagar',
    listo: 'Listo. Pagaste $35.000.',
  },
  /** Rótulo corto de cada paso (bajo la escena) y su versión completa para lectores de pantalla. */
  pasos: [
    { rotulo: 'Camilo quiere ayudar a su mamá', lector: 'Camilo, en otro país y de noche, piensa: "Tengo que enviarle plata a mi mamá."' },
    { rotulo: 'Camilo le crea una llave a Gloria', lector: 'En su app, Camilo crea la llave de Gloria, con cupo de $800.000 al mes y tope de $150.000 por pago, y toca Invitar. La llave viaja por la línea de plata hasta Colombia.' },
    { rotulo: 'Le llega la invitación al chat', lector: 'A Gloria le llega al chat la invitación: "Hola, Gloria. Camilo te dio una llave. Tienes $428.000 disponibles este mes."' },
    { rotulo: 'Gloria escanea el QR de la tienda', lector: 'Gloria manda la foto del QR de la tienda. El chat responde "Tienda Don Jose · $35.000" y ella toca Pagar.' },
    { rotulo: 'Gloria paga y Camilo lo ve', lector: 'El chat dice "Listo. Pagaste $35.000." Aparece el visto bueno y el tendero levanta el brazo. En la app de Camilo aparece el movimiento "Tienda Don Jose · $35.000"; el resto sigue en dólares digitales.' },
  ],
  pausar: 'Pausar animación',
  reanudar: 'Reanudar animación',
} as const;
