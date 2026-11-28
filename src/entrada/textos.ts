/** Textos fijos de la página de entrada (S-128). Nada de la URL se mezcla con ellos. */
export const ETIQUETA_PROTOTIPO = 'Prototipo de hackathon · datos simulados · no oficial de Belo';

export const TEXTOS = {
  marca: 'Belo Llavero',
  frase: 'Comparte la plata con alguien de confianza sin entregarle la cuenta ni la tarjeta.',
  paraQuien:
    'El dueño de la cuenta le da una llave a alguien de su confianza. Esa persona le manda al bot de Telegram la foto del QR de una tienda y paga ella misma con un botón, sobre la cuenta del dueño, aunque no tenga cuenta bancaria propia.',
  intencion:
    'Que mandar plata a la familia deje de ser solo un giro: autonomía para quien la recibe y control para quien la envía.',
  ia: 'Paga la persona, con un botón. La inteligencia artificial solo ayuda a entender el mensaje: nunca paga ni decide.',
  enlacePruebalo: 'Pruébalo tú en tres pasos',
  enlaceComoFunciona: 'Ver cómo funciona',
  escenaAlt:
    'Ilustración: en otro país, de noche, una persona le da una llave desde su celular. La llave viaja por una línea de plata hasta una tienda de barrio en Colombia, donde una señora paga el mercado al tendero con su celular frente a un código QR. Aparece un visto bueno.',
  escenaAfuera: 'Desde otro país',
  escenaTienda: 'En una tienda de barrio, en Colombia',
  videoTitulo: 'Video del recorrido',
  videoProximamente: 'Video del recorrido: próximamente',
  videoProximamenteDetalle: 'Mientras tanto, puedes recorrer la demo tú mismo en tres pasos.',
  videoTituloAccesible: 'Video del recorrido de Belo Llavero',
  llaveTitulo: 'Cómo funciona una llave',
  llaveIntro: 'Cuatro ideas para entenderla en un minuto.',
  llaveIdeas: [
    {
      titulo: 'Un cupo y unas reglas',
      texto:
        'El dueño define cuánta plata puede usar la llave, el tope por pago, las categorías permitidas y cuántos pagos al día.',
    },
    {
      titulo: 'Paga la persona, con una foto y un botón',
      texto:
        'Le manda la foto del QR al bot de Telegram, no al dueño, y paga ella misma con un botón. La inteligencia artificial solo entiende el mensaje.',
    },
    {
      titulo: 'El dueño ve cada pago y puede congelar la llave',
      texto:
        'En su panel ve en qué se gastó cada pago, en tiempo real, y puede congelar la llave cuando quiera.',
    },
    {
      titulo: 'Lo que se sale de las reglas lo decide el dueño',
      texto:
        'No aprueba cada pago, solo lo que se sale: si supera el tope, el cupo o la categoría, lo aprueba una vez, lo rechaza o, si es por monto, sube el límite.',
    },
  ],
  paraQuienTitulo: 'Para personas y familias',
  paraQuienCasos: [
    'Una mamá en Colombia que recibe apoyo de su hijo en otro país y paga el mercado en la tienda del barrio.',
    'Un hijo que estudia lejos y paga sus gastos del mes con un cupo que le da su familia.',
    'Sirve en comercios que cobran con código QR (formato Bre-B en Colombia), como la tienda del barrio. No es para empresas.',
  ],
  pruebaloTitulo: 'Pruébalo tú',
  pruebaloIntro: 'Tres pasos, sin registrarte. Recibes tu propio espacio de prueba, aislado del de los demás.',
  paso1: 'Toca Probar y entra al panel del dueño.',
  paso1Detalle: 'Se crea tu espacio de prueba y entras como Camilo, quien da la llave.',
  botonProbar: 'Probar',
  botonProbarEspera: 'Creando tu espacio…',
  errorProbar: 'No se pudo crear tu espacio. Intenta de nuevo en un momento.',
  paso2: 'Abre el bot de Telegram como Gloria.',
  paso2Detalle: 'Desde el panel abres el bot de tu espacio: tu chat queda vinculado a Gloria, quien recibe la llave.',
  paso3: 'Mándale al bot la foto de un QR de muestra.',
  paso3Detalle: 'Toca Pagar y mira cómo se actualiza el panel de Camilo. Si la foto no se lee, copia el código del QR y pégalo en el chat.',
  enlaceQr: 'Ver los QR de muestra',
  vencido: 'Tu espacio de prueba venció. Crea otro con el botón de abajo.',
  lleno: 'Hoy ya se crearon todos los espacios de prueba. Vuelve a intentarlo más tarde.',
  construidoTitulo: 'Lo que ya funciona',
  construidoIntro: 'Todo esto funciona hoy en la demo.',
  construido: [
    'Un bot real de Telegram: recibe la foto del QR y guía el pago con botones.',
    'Lectura del QR con el formato público de Bre-B, con o sin monto.',
    'Inteligencia artificial que entiende el mensaje y lo compara con el QR; no paga, no aprueba ni cambia reglas.',
    'Un panel en tiempo real con saldo, movimientos y solicitudes.',
    'Si la persona no contesta, el bot le recuerda a los 5 minutos y cierra la solicitud a los 15.',
    'Más de 1.900 pruebas automáticas, con una batería de mensajes tramposos que el sistema bloquea.',
  ],
  pie: 'El detalle técnico está en el repositorio',
  pieAviso:
    'Proyecto del Hackathon 30X, reto Plata sin fronteras. Demo con datos de prueba; no es un producto oficial de Belo.',
  metaTitulo: 'Belo Llavero · comparte tu plata sin entregar la cuenta',
  metaDescripcion:
    'Una llave con cupo y reglas para que alguien de confianza pague desde Telegram, sobre tu cuenta, sin entregarle la cuenta ni la tarjeta. Demo del Hackathon 30X.',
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
