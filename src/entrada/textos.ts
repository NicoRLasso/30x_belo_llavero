/** Textos fijos de la página de entrada (S-128). Nada de la URL se mezcla con ellos. */
export const ETIQUETA_PROTOTIPO = 'Prototipo de hackathon · datos simulados · no oficial de Belo';

export const TEXTOS = {
  marca: 'Belo Llavero',
  frase: 'Dale a tu mamá una llave para pagar con tu plata, desde Telegram, con las reglas que tú pones.',
  paraQuien:
    'Para quien manda plata a su familia y no quiere dar su cuenta: ella paga escaneando un QR desde el chat, sin cuenta bancaria propia, sobre la cuenta verificada del dueño. Tú apruebas lo que se salga de las reglas.',
  videoTitulo: 'Video del recorrido',
  videoProximamente: 'Video del recorrido: próximamente',
  videoProximamenteDetalle: 'Mientras tanto, puedes recorrer la demo tú mismo en tres pasos.',
  videoTituloAccesible: 'Video del recorrido de Belo Llavero',
  pruebaloTitulo: 'Pruébalo tú',
  pruebaloIntro: 'Tres pasos, sin registrarte. Recibes tu propio espacio de prueba, aislado del de los demás.',
  paso1: 'Abre el panel como Camilo, el dueño.',
  paso1Detalle: 'Se crea tu espacio de prueba y entras directo al panel.',
  botonProbar: 'Probar',
  botonProbarEspera: 'Creando tu espacio…',
  errorProbar: 'No se pudo crear tu espacio. Intenta de nuevo en un momento.',
  paso2: 'Abre el bot de Telegram como Gloria, la mamá.',
  paso2Detalle: 'El panel te da el enlace del bot para tu espacio; aquí no hace falta nada más.',
  paso3: 'Fotografía desde la pantalla uno de los QR de muestra.',
  paso3Detalle: 'Si la foto no se lee, copia el código del QR y pégalo en el chat: es el camino seguro.',
  enlaceQr: 'Ver los QR de muestra',
  vencido: 'Tu espacio de prueba venció. Crea otro con el botón de abajo.',
  lleno: 'Hoy ya se crearon muchos espacios de prueba; mira el recorrido en video.',
  llenoDetalle: 'Se alcanzó el límite de espacios. Vuelve más tarde para entrar tú mismo.',
  realTitulo: 'Qué es real y qué es simulado',
  realColumna: 'Real',
  simuladoColumna: 'Simulado',
  real: [
    'El bot de Telegram',
    'La lectura del QR con el formato público de Bre-B',
    'Las reglas de la llave',
    'La aprobación del dueño',
    'La comprensión de mensajes con IA: solo interpreta; no decide ni paga',
    'La actualización en vivo del panel',
  ],
  simulado: [
    'La cuenta Belo',
    'Los dólares digitales',
    'La conversión y el pago al comercio',
    'Los QR: son de muestra',
    'El costo de conversión (1 %): es ilustrativo',
    'La verificación de identidad del dueño: no se hace en el prototipo; se da por hecha.',
  ],
  pie: 'Código del proyecto en GitHub',
  pieAviso: 'Proyecto hecho para un hackathon. No es un producto de Belo ni está respaldado por Belo.',
  metaTitulo: 'Belo Llavero · prototipo de hackathon',
  metaDescripcion:
    'Prototipo de hackathon con datos simulados: una llave para que tu mamá pague desde Telegram con las reglas que tú pones. No oficial de Belo.',
  qrTitulo: 'QR de muestra para la demo',
  qrIntro:
    'Fotografía el QR desde esta pantalla y mándaselo al bot. Si la foto no se lee, usa el botón de copiar y pega el texto en el chat.',
  copiar: 'Copiar código',
  copiado: 'Copiado',
  copiarFallo: 'Tu navegador no deja copiar solo. Selecciona el código de abajo y cópialo.',
  campoCodigo: 'Código del QR',
} as const;

/** Qué demuestra cada QR de muestra, por id (comercio y monto salen de `MUESTRAS`). */
export const DEMUESTRA_QR: Readonly<Record<string, string>> = {
  'don-jose': 'Pago normal: está dentro de las reglas y pasa directo.',
  drogueria: 'Supera el tope: el dueño recibe la solicitud y decide.',
  licorera: 'Categoría no permitida: no pasa sin el permiso del dueño.',
  panaderia: 'Sin monto: el bot pregunta cuánto se va a pagar.',
};
