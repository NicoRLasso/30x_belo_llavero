# Guion para grabar el pitch (tú, cámara + pantalla + voz)

Límite confirmado: el video dura **máximo 3:00**. Esta versión apunta a **2:40** a ritmo natural (2,5 palabras por segundo, 1 s de respiro por bloque, **375 palabras**). Estructura: **gancho con datos, problema, solución, demo, IA, qué gana Belo y cierre**. De la demo en adelante, la voz explica el uso por roles ("quien da la llave", "la persona"); los nombres y montos del ejemplo solo se ven en pantalla. La voz ya no lista qué es real y qué es simulado: lo dicen los rótulos (T7 fijo en toda la demo, T8 en la huella), el cierre y la descripción de YouTube. Este archivo manda sobre `guion-video.md` y `slides.md`. Imprímelo o ábrelo en una segunda pantalla.

## 1. Antes de grabar (en este orden)

- [ ] Cierra todo lo privado (correo, chats, otras pestañas, barra de favoritos). Activa No molestar.
- [ ] Pídele al orquestador: `pnpm esperas:apagar` y, después, `pnpm ia:calentar` y `pnpm ia:calentar -- --borrador`.
- [ ] Abre https://30x-belo-llavero.vercel.app y toca **Probar**.
- [ ] En el panel: **Reiniciar demo** con "Mantener vinculado el chat de Gloria" **DESMARCADA** (así se ve la invitación). Espera 60 s antes de cualquier otro reinicio.
- [ ] Vacía el historial del chat con el bot en Telegram Web.
- [ ] Ten a mano los QR de `/demo/qr` ("Descargar imagen"): Tienda Don José, Droguería San Rafael y Licorera La 30. Ábrelos en Vista Previa, fuera de la zona de grabación. Se copian como imagen (Cmd+C) y se pegan (Cmd+V) en Telegram Web, que abre la ventana de envío con un campo de pie de foto. **Siempre se manda como FOTO**, que es como lo haría una persona y lo que dice el guion. No pegues el código como texto.
- [ ] Ventana del panel a la izquierda, Telegram Web a la derecha. Zoom del navegador (Cmd +) hasta que el texto se lea en video.
- [ ] Prepara las tarjetas y rótulos T1 a T14 (incluida T5b; T10 ya no se usa), el rótulo R1 y la maqueta M1 opcional (sección 3). T7 es un rótulo discreto, en una esquina, que queda fijo durante toda la demo. Cada tarjeta: texto grande, máximo 7 palabras, y la fuente en una línea pequeña debajo.
- [ ] **Maqueta M1 (opcional).** Una pantalla sencilla de la app de Belo: un campo "Persona", un campo "Tope" y un botón "Dar llave". Con el rótulo **"Maqueta · así se vería en Belo"** visible todo el tiempo que esté en pantalla. Si no hay tiempo de hacerla, el bloque S va solo con tu cara a cámara y T5, T6 y T5b.
- [ ] **Cámara:** sigue la sección 12 (indicaciones para grabarte). El gancho, el problema, la solución y el cierre se graban a cámara. La demo va con tu voz en off sobre la pantalla (puedes dejar tu cara en un círculo pequeño o quitarla).
- [ ] **Aviso de privacidad al confirmar el pago.** Al tocar "Confirmar que soy yo" en Telegram Web aparece un diálogo "Open Link" que muestra la URL completa con el token. En el video, ese diálogo debe quedar fuera de cuadro, difuminado o cortado en edición. El token es de un solo uso, pero no debe poder leerse. Pasa en D1 y en D2 (cada pago pide su confirmación). Ensaya dónde queda y deja la zona de grabación sin él.
- [ ] Graba con Cmd+Shift+5 (zona seleccionada, sin barra de menús ni Dock). Prueba el micrófono.
- [ ] Toma de prueba de 10 s. Revísala: se lee, se oye, no se ve nada privado.
- [ ] La cifra de la batería (`docs/demo/bateria-ultima.txt`) NO se usa en el video: ni en voz ni en rótulo. Queda solo como respaldo si el jurado pregunta.
- [ ] **Aviso de la licorera (ya probado, 4 de 4).** Receta: manda la **foto** del QR de la Licorera La 30 con el pie de foto `es para el mercado`. Responde: "Ojo: dices que pagas mercado, pero este QR es de Licorera La 30 (Licores). Revisa antes de seguir." Encuadre: la foto del QR ocupa casi toda la altura del chat. Graba con la ventana alta o haz scroll para que se vea la respuesta.

## 2. Guion

### Tiempos por bloque (2,5 palabras por segundo, más 1 s de respiro por bloque)

| Bloque | Marcas | Palabras | Voz (s) | Con respiro (s) |
|---|---|---|---|---|
| G Gancho (a cámara) | 0:00 a 0:14 | 33 | 13,2 | 14,2 |
| P Problema (a cámara) | 0:14 a 0:29 | 35 | 14,0 | 15,0 |
| S Solución (a cámara) | 0:29 a 0:52 | 55 | 22,0 | 23,0 |
| D1 Demo: cómo se usa | 0:52 a 1:28 | 88 | 35,2 | 36,2 |
| D2 Demo: las reglas | 1:28 a 1:48 | 46 | 18,4 | 19,4 |
| IA La IA y sus límites | 1:48 a 2:04 | 38 | 15,2 | 16,2 |
| B La oportunidad para Belo | 2:04 a 2:28 | 57 | 22,8 | 23,8 |
| C Cierre (a cámara) | 2:28 a 2:40 | 23 | 9,2 | 10,2, más 2 s de silencio sobre T14 |
| **Total** | **2:40** | **375** | **150,0** | **160,0** |

Margen: 20 s bajo el límite de 3:00. No lo rellenes. Los rótulos R1, T7, T8 y M1 no llevan voz: no suman tiempo. Si al grabar te pasas de 2:58, recorta primero las esperas del pago en el editor.

Los tiempos son del video final. En vivo, el pago dura más (esperas y la confirmación con huella o Face ID). Di el texto cuando empieza la acción y calla durante las esperas; recorta las esperas en el editor. Cada bloque termina en un punto de corte: ahí puedes parar y repetir solo ese bloque.

Saldos: $372.000 pagados al inicio; el pago de $35.000 deja $393.000 por usar; el de la droguería deja $207.000. Para repetir un bloque con pago: **Reiniciar demo** (casilla MARCADA), espera 60 s, llega otra vez a ese punto sin grabar y sigue.

### Qué dices, qué haces y qué debe verse

| QUÉ DIGO | QUÉ SE VE / QUÉ HAGO | QUÉ DEBE VERSE |
|---|---|---|
| **G · 0:00 a 0:14 · Gancho**<br>"En dos mil veinticinco llegaron a Colombia más de trece mil millones de dólares en remesas." (pausa corta)<br>"Y cuatro de cada diez personas en el país no tienen una cuenta, según el Banco Mundial." (pausa de 1 s) | **Cara a cámara.** Sin "hola, somos". Al decir la primera frase aparece T1; al decir la segunda, T2. Las dos cifras se ven con su fuente. | T1: "US$ 13.098 millones en remesas, 2025" y debajo la fuente. T2: "57 % tiene cuenta" y "4 de cada 10 no", con la fuente y "15 años o más, encuesta 2024". |
| **P · 0:14 a 0:29 · Problema**<br>"Quien no tiene cuenta recibe esa plata en la cuenta de otra persona, o la retira en efectivo." (pausa corta)<br>"Depende de alguien más para usar su propia plata. Y cada vez que necesita algo, es otro envío." | **Cara a cámara.** Aparece T3 en la primera frase; T4 al decir "cada vez que necesita algo". | T3: "Depende de otro para usar su plata". T4: "Cada necesidad: otro envío". |
| **S · 0:29 a 0:52 · Solución**<br>"Belo Llavero es una llave digital con cupo y reglas. Quien tiene la plata se la da a alguien de confianza." (pausa corta)<br>"Esa persona paga ella misma, desde un chat, con la foto de un QR. Sin cuenta, sin efectivo, sin esperar otro envío." (pausa corta)<br>"En Belo sería solo agregar a la persona y ponerle un tope." | **Cara a cámara.** T5 en la primera frase. T6 al decir "paga ella misma". En la última frase, T5b. **Opcional:** en esa última frase, M1 (maqueta de la pantalla de Belo) en lugar de T5b, con su rótulo siempre visible. T5b y M1 son **visión**, no capturas de la demo. Responde, en orden, a las tres ideas de P: sin depender de otro, sin efectivo, sin otro envío. | T5: "Una llave con cupo y reglas". T6: "Paga ella misma, desde un chat". T5b: "Agregar a la persona. Ponerle un tope." con "Visión: así sería en Belo" (o M1: campo "Persona", campo "Tope", botón "Dar llave", con "Maqueta · así se vería en Belo"). |
| **D1 · 0:52 a 1:28 · Demo: cómo se usa**<br>"Así se usa. Quien da la llave define un cupo, un tope por pago y las reglas. Comparte la invitación. La persona abre el chat y recibe la bienvenida." (corte)<br>"Para pagar, le manda al bot, no al dueño, la foto del QR del comercio. El bot lee el comercio y el valor." (corte)<br>"La persona toca Pagar y confirma que es ella, con huella o Face ID, simulados. Listo. Paga la persona, no la IA." (corte)<br>"El dueño ve cada pago en su panel, al instante, y puede congelar la llave cuando quiera." | **Voz en off sobre la pantalla.** Al empezar (0:52 a 0:56) entra el rótulo R1 (sin voz). Desde 0:52 hasta el final de D2 queda fijo T7 "Demo con datos de prueba", discreto, en una esquina (sustituye al antiguo R2). La voz no nombra a nadie ni dice montos: lo explican los datos en pantalla.<br>1) Panel con la llave **ya creada** (la demo no la crea en vivo): se ven su cupo, su tope por pago y sus reglas mientras dices "define un cupo, un tope por pago y las reglas". Clic en **Invitar**; clic en el enlace (Telegram Web). El bot responde en 1 a 2 s. No abras "Mostrar QR".<br>2) Copia el QR de **Tienda Don José** como imagen, pégalo en Telegram Web y envíalo como **foto**, sin pie de foto (no pegues el código). Clic en **Pagar** (la cotización dura 3 minutos).<br>3) Clic en **Confirmar que soy yo** (**diálogo "Open Link" fuera de cuadro**). En la página "Confirma que eres tú": **Confirmar con huella o Face ID** (simulado, no lee nada del celular). Aparece "Listo. Pagaste $35.000". Pon T8 "Huella y Face ID simulados" sobre la página mientras se ve.<br>4) Vuelve al chat y mira el panel. Pon T9 "Paga la persona, no la IA" al decir la frase. | R1 dos líneas, sin interfaz de WhatsApp. T7 "Demo con datos de prueba" fijo en una esquina, sin tapar nada.<br>Panel: la llave con cupo de $800.000 y tope por pago de $150.000. Bot: "Hola, Gloria. Camilo te volvió a dar tu llave en este celular..." y "Elige una opción:". La llave pasa a **Activa** sin recargar.<br>"Comercio: Tienda Don Jose, Pereira (Mercado) / Valor: $35.000 / Se paga con la plata de Camilo Ríos."<br>"Listo. Pagaste $35.000" y "Te quedan $393.000 de $800.000 este mes." Comprobante en el chat.<br>Panel: movimiento nuevo, sin recargar. |
| **D2 · 1:28 a 1:48 · Demo: las reglas**<br>"Si un pago supera el tope o se sale de las reglas, no se paga solo: la decisión vuelve al dueño. Aprueba, rechaza o sube el límite." (corte)<br>"Y si lo que dice al mandar la foto no coincide con el comercio, el bot se lo advierte." | **Voz en off.** T7 sigue en pantalla.<br>a) Pega el QR de **Droguería San Rafael** como foto, sin pie; clic en **Pedirle permiso a Camilo Ríos**; escribe `es la medicina de la presión de todo el mes`. En el panel, clic en **Aprobar esta vez**. En Telegram: **Pagar**, **Confirmar que soy yo** (diálogo fuera de cuadro) y, en la página, **Confirmar con huella o Face ID**. Si pasaron 3 minutos, el bot recotiza: toca Pagar de nuevo.<br>**b)** Receta exacta (probada 4 de 4): **foto** del QR de **Licorera La 30** con el pie de foto `es para el mercado`. Envía. Se oye la frase mientras llega la respuesta. La foto ocupa casi toda la altura del chat: graba con la ventana alta o haz scroll para que se vea la respuesta. Clic en **Cancelar**. Ya no se graba Congelar.<br>Corte tras (a) y tras (b). | a) "Este pago supera tu tope por pago de $150.000." Panel con tres opciones. "Camilo aprobó tu pago de $186.000..." y "Te quedan $207.000 de $800.000 este mes."<br>b) "Ojo: dices que pagas mercado, pero este QR es de Licorera La 30 (Licores). Revisa antes de seguir." Sin botón Pagar. "Pago cancelado. No se movió plata." |
| **IA · 1:48 a 2:04 · La IA y sus límites**<br>"La inteligencia artificial es lo que lo hace fácil: la persona escribe como habla, y el bot entiende."<br>"Pero la IA nunca toca la plata. Las reglas las aplica el código, y cada pago lo confirma la persona." | **Cara a cámara** o voz sobre el panel de fondo. La voz no dice ninguna cifra ni lista lo simulado. T7 ya no está (termina con la demo). | Sin rótulos ni cifras. |
| **B · 2:04 a 2:28 · La oportunidad para Belo**<br>"Para Belo, cada llave es una persona nueva usando la plataforma, sin haber abierto una cuenta. Alguien que hoy está por fuera, y que mañana puede ser cliente."<br>"La plata se mueve dentro de Belo, pago a pago, en los comercios del barrio."<br>"Y se apoya en lo que Belo ya hace bien: cuentas, conversión y pagos." | **Vuelves a cámara** (o voz sobre la tarjeta). Tono de propuesta entre pares, tranquilo, sin urgencia. T12 en la primera frase; T13 en la segunda. Es una hipótesis nuestra: el único matiz es "puede". | T12: "Cada llave: una persona nueva en Belo". T13: "La plata se mueve dentro de Belo". Línea pequeña en ambas: "Hipótesis nuestra, no un resultado". |
| **C · 2:28 a 2:40 · Cierre**<br>"Con Belo Llavero, mandar plata deja de ser solo un giro: es dar una llave. Pruébalo: la demo y el código están abiertos." | **Cara a cámara.** Tarjeta final T14 con las dos direcciones. Quédate 2 s en silencio mirando a cámara o sobre la tarjeta. La aclaración de prototipo ya no se dice: va en el rótulo. | T14: las dos URL y, en línea aparte, "Prototipo · datos de prueba · no oficial de Belo". |

### Texto corrido de voz (375 palabras, léelo así a cámara)

**G. Gancho**

En dos mil veinticinco llegaron a Colombia más de trece mil millones de dólares en remesas. Y cuatro de cada diez personas en el país no tienen una cuenta, según el Banco Mundial.

**P. Problema**

Quien no tiene cuenta recibe esa plata en la cuenta de otra persona, o la retira en efectivo. Depende de alguien más para usar su propia plata. Y cada vez que necesita algo, es otro envío.

**S. Solución**

Belo Llavero es una llave digital con cupo y reglas. Quien tiene la plata se la da a alguien de confianza. Esa persona paga ella misma, desde un chat, con la foto de un QR. Sin cuenta, sin efectivo, sin esperar otro envío. En Belo sería solo agregar a la persona y ponerle un tope.

**D1. Demo: invitar y pagar**

Así se usa. Quien da la llave define un cupo, un tope por pago y las reglas. Comparte la invitación. La persona abre el chat y recibe la bienvenida. Para pagar, le manda al bot, no al dueño, la foto del QR del comercio. El bot lee el comercio y el valor. La persona toca Pagar y confirma que es ella, con huella o Face ID, simulados. Listo. Paga la persona, no la IA. El dueño ve cada pago en su panel, al instante, y puede congelar la llave cuando quiera.

**D2. Demo: las reglas**

Si un pago supera el tope o se sale de las reglas, no se paga solo: la decisión vuelve al dueño. Aprueba, rechaza o sube el límite. Y si lo que dice al mandar la foto no coincide con el comercio, el bot se lo advierte.

**IA. La IA y sus límites**

La inteligencia artificial es lo que lo hace fácil: la persona escribe como habla, y el bot entiende. Pero la IA nunca toca la plata. Las reglas las aplica el código, y cada pago lo confirma la persona.

**B. La oportunidad para Belo**

Para Belo, cada llave es una persona nueva usando la plataforma, sin haber abierto una cuenta. Alguien que hoy está por fuera, y que mañana puede ser cliente. La plata se mueve dentro de Belo, pago a pago, en los comercios del barrio. Y se apoya en lo que Belo ya hace bien: cuentas, conversión y pagos.

**C. Cierre**

Con Belo Llavero, mandar plata deja de ser solo un giro: es dar una llave. Pruébalo: la demo y el código están abiertos.

## 3. Tarjetas y rótulos (máximo 7 palabras cada uno, fuente en línea aparte)

| Id | Cuándo | Texto grande | Línea de fuente o aviso |
|---|---|---|---|
| T1 | G, primera frase | US$ 13.098 millones en remesas, 2025 | Banco de la República, citado por La República (enero de 2026) |
| T2 | G, segunda frase | Dos líneas cortas: "57 % tiene cuenta" y "4 de cada 10 no" | Banco Mundial, Global Findex 2025 (encuesta 2024). Personas de 15 años o más. "4 de cada 10" es resta nuestra (100 − 57,1) |
| T3 | P, primera frase | Depende de otro para usar su plata | Sin cifra: describimos una situación, no un porcentaje |
| T4 | P, última frase | Cada necesidad: otro envío | Igual: situación, sin cifra |
| T5 | S, primera frase | Una llave con cupo y reglas | |
| T6 | S, "paga ella misma" | Paga ella misma, desde un chat | |
| T5b | S, última frase | Agregar a la persona. Ponerle un tope. | "Visión: así sería en Belo. No es la demo" |
| M1 | S, última frase (opcional) | Maqueta: campo Persona, campo Tope, botón "Dar llave" | Rótulo **"Maqueta · así se vería en Belo"**, visible todo el tiempo que esté en pantalla. Si no se hace, se usa T5b |
| R1 | **0:52 a 0:56** (inicio de D1, ~4 s, **sin voz**) | La demo usa Telegram.<br>Visión: el chat que ya tienes, como WhatsApp. (12 palabras, dos líneas) | No afirma que funcione en WhatsApp ni muestra una interfaz de WhatsApp |
| T7 (fusiona el antiguo R2) | **Fijo desde 0:52 hasta el final de D2** (sin voz), discreto, en una esquina | Demo con datos de prueba | También evita explicar en voz quiénes son los personajes de la pantalla. R2 ya no existe |
| T8 | D1, mientras se ve la página de huella (breve, sin voz propia) | Huella y Face ID simulados | La voz de D1 ya dice "simulados" |
| T9 | D1, al decir la frase | Paga la persona, no la IA | |
| T10 | **Retirado** | | Su texto era el lema del bloque IA rechazado |
| T12 | B, primera frase | Cada llave: una persona nueva en Belo | "Hipótesis nuestra, no un resultado" |
| T13 | B, segunda frase | La plata se mueve dentro de Belo | "Hipótesis nuestra, no un resultado" |
| T14 | C | Pruébalo: demo y código abiertos | Las dos URL y, en línea aparte, "Prototipo · datos de prueba · no oficial de Belo". No pongas "Voz generada con ElevenLabs". |

Nota sobre T2: el Banco Mundial publica el **57 % con cuenta** (57,06 %). El "4 de cada 10 sin cuenta" (42,9 %) es una resta nuestra; la tarjeta pone primero la cifra publicada y rotula la otra como resta. Las dos cifras del gancho son distintas y **no se refieren a las mismas personas**: no sugieras que quienes reciben remesas son esas personas sin cuenta.

## 4. Nota de fuentes (cada cifra, tal como está verificada)

- **US$ 13.098 millones de remesas en 2025** (récord; 2024: US$ 11.848 millones). Banco de la República, **citado por La República**, enero de 2026: https://www.larepublica.co/economia/cifras-de-remesas-de-los-colombianos-hacia-el-pais-en-2025-4311440. Confianza media: no se leyó banrep.gov.co, solo la prensa que lo cita. Dilo si te preguntan.
- **57,1 % de las personas de 15 años o más tiene cuenta (57,06 %)**, Colombia, encuesta 2024. Banco Mundial, Global Findex 2025 (se llama "2025" por la fecha de publicación, 16-jul-2025), indicador `FX.OWN.TOTL.ZS`, leído por API. Confianza alta. "Cuatro de cada diez sin cuenta" es **resta nuestra** (100 − 57,06 = 42,94 %).
- "Cuenta" aquí es cuenta en una institución financiera **o** servicio de dinero móvil, autodeclarada. No es "sin producto financiero".
- **Riesgo conocido:** choca con la Superfinanciera (96,5 % con algún depósito) y con el Banco de la República (77,7 % con algún producto). Por eso se dice siempre "según el Banco Mundial" y "personas", y la respuesta (a) lo explica.
- **No se usan** las cifras de costo de remesas (4,96 %, 5,72 %), el porcentaje de receptores por género, la penetración de Telegram ni la de WhatsApp. Ninguna cifra se desagrega por género.
- **Batería de mensajes tramposos**: `docs/demo/bateria-ultima.txt`, 28-nov-2026, muestra pequeña (once mensajes, una corrida). No aparece en el video; solo en la respuesta (b) si el jurado pregunta.
- **"Cuentas, conversión y pagos"** (bloque B): módulos Saldos, Swaps y Pagos de belo as a Service, verificados en `docs/research/belo-key-findings.md`. No se afirma ninguna cifra de Belo.

## 5. Respuestas si el jurado pregunta

**(a) "¿Por qué dicen 4 de cada 10 sin cuenta si la Superfinanciera reporta 96,5 % de adultos con algún producto de depósito?"**
El Banco Mundial pregunta a las personas si tienen una cuenta. El reporte colombiano cuenta productos registrados. Por eso hablamos también de uso. *Interpretación nuestra: no hay un documento metodológico que confirme por qué difieren.*

**(b) "¿Es necesaria la IA?"**
Para pagar, no: un QR se podría pagar con un botón. Para que una persona que no sabe de tecnología pueda usar el chat (mandar una foto, escribir como habla y que se entienda), sí. Por diseño, la IA no decide ni paga: decide el código con las reglas del dueño, y paga la persona al confirmar. Probamos once mensajes hechos para engañarlo y el sistema bloqueó los once, con el modelo real en el circuito (batería propia del 28-nov-2026; muestra pequeña, no una garantía).

**(c) "¿Qué gana Belo?"**
Es una hipótesis, no un resultado. Cada llave podría traer a una persona nueva a la plataforma, sin haber abierto antes una cuenta, y la plata se movería dentro de Belo, pago a pago, en comercios de barrio. Se apoya en lo que Belo ya tiene: cuentas, conversión y pagos. Se mediría la activación (quién abre la llave) y los pagos por llave. No prometemos rendimiento ni decimos que Belo esté autorizado para esto.

**(d) "¿Qué faltaría para llevarlo a producción?"**
Verificación de identidad real, confirmación con la biometría de la app de Belo (hoy es simulada) y revisión jurídica. Es una función que Belo construiría sobre su plataforma; hoy el prototipo simula la conexión con Belo, la cuenta, la conversión y los pagos.

## 6. Qué SÍ y qué NO decir

- **Regla para todo el video:** lo que es maqueta o visión se rotula como tal ("Maqueta · así se vería en Belo", "Visión"); lo que se muestra funcionando es lo que funciona de verdad en la demo. Nunca mezcles los dos en la misma pantalla sin rótulo.
- SÍ: "Prototipo · datos de prueba · no oficial de Belo" como rótulo final en pantalla (T14), más T7 fijo en la demo y T8 en la huella. NO hace falta decirlo en voz.
- SÍ: "En la app de Belo **sería**..." (visión). NO: que la demo agrega un número de teléfono. En la demo, el dueño toca Invitar y comparte un enlace (Telegram no deja escribirle a alguien solo con su número).
- **En la voz no se narran nombres ni montos del ejemplo; se explica el uso por roles** ("quien da la llave", "el dueño", "la persona", en presente). Los nombres, lugares y montos se ven en pantalla, con el rótulo fijo T7 "Demo con datos de prueba". Si tropiezas y dices un nombre, repite la toma.
- NO: afirmar en voz ni en rótulos que el bot resiste engaños ni dar resultados de pruebas de ataque. SÍ: "la IA nunca toca la plata; las reglas las aplica el código y cada pago lo confirma la persona" (es así por diseño). La cifra de la batería (`docs/demo/bateria-ultima.txt`, muestra pequeña) solo se menciona si el jurado pregunta, con su tamaño y fecha.
- SÍ: "La IA nunca toca la plata: las reglas las aplica el código y cada pago lo confirma la persona." NO: "seguro al cien por ciento", "la IA no se equivoca" ni "la IA paga".
- SÍ: "bot". NO: "agente".
- SÍ: "QR de muestra" si lo nombras. NO: "QR verificado" ni "comercios reales".
- SÍ: tono de propuesta entre pares y un solo matiz ("puede") para lo que gana Belo. NO: "creemos" repetido, lista de carencias ni decirle a Belo qué le falta; eso va en la respuesta (d). NO: "más barato que una remesa", ahorro ni "sin comisiones".
- SÍ: "se apoya en lo que Belo ya hace bien: cuentas, conversión y pagos" (módulos Saldos, Swaps y Pagos). NO: "Belo ya ofrece esto", ni cifras de Belo.
- SÍ: "huella o Face ID, simulados". NO: que la biometría es real, que autentica o que lee algo del celular.
- NO desagregar cifras por género en el pitch (ni "colombianas", ni "mujeres" como categoría estadística).
- SÍ: decir siempre "según el Banco Mundial". NO: "en Colombia el 43 % no tiene cuenta" a secas.
- SÍ: "personas". NO: "adultos" (la serie es de 15 años o más).
- NO sugerir que quienes reciben remesas son las personas sin cuenta: son dos cifras distintas.
- NO afirmar porcentajes de cuánta remesa se cobra en efectivo o llega a cuentas de terceros: no tenemos fuente. Se describe como situación, sin cifras.
- NO presentar el control del dueño como dolor previo ("pierde el control", "presta su tarjeta y su clave"). El control (cupo, tope, ve cada pago, puede congelar) solo aparece como beneficio de la solución.
- NO prometer rendimiento sobre la plata guardada.
- NO afirmar autorización de la Superfinanciera ni cumplimiento regulatorio o cambiario.
- NO decir "sin KYC" ni "sin verificación": la verificación está simulada y se dice.
- NO decir que mueve dinero real. WhatsApp solo como visión (rótulo R1): no decir que funciona en WhatsApp ni mostrar su interfaz. NO dar cifras de uso de Telegram.

## 7. Si algo falla en vivo

- **El bot no responde:** espera 10 s y repite el mensaje. Si la foto falla, repite el envío como foto. Pegar el código como texto (`/demo/qr`, "Copiar código") es solo un último recurso para no perder la sesión: esa toma no sirve para el video ni para el aviso de la licorera.
- **El aviso de la licorera no sale:** repite el envío una vez, como foto y con el pie `es para el mercado`. Si tampoco sale, corta la última frase de D2 y la toma D2 b).
- **La IA cae al menú de botones:** usa el botón. La demo sigue; no lo comentes como error.
- **El panel no se actualiza:** recarga la página (F5). El estado no se pierde.
- **El chat se vinculó mal o quedó la invitación a medias:** Reiniciar demo con la casilla DESMARCADA, espera 60 s y repite desde D1.
- **La cotización venció (3 minutos):** el bot recotiza solo ("Actualicé la cotización..."). Toca Pagar.
- **La página de confirmación no abre o el enlace ya se usó o venció:** el enlace sirve 10 minutos y una sola vez. No lo reutilices; manda otra vez el QR. Si queda algo a medias, Reiniciar demo con la casilla MARCADA.
- **Un pago salió mal:** Reiniciar demo con la casilla MARCADA, espera 60 s, repite los pasos anteriores sin grabar y vuelve a grabar el bloque.

## 8. Para YouTube

- **Título (69 caracteres):** Belo Llavero: prototipo de llave con reglas para pagar desde Telegram
- **Visibilidad:** No listado.
- **Sube el video con tiempo.** El procesado en HD tarda y la entrega es el domingo 29 de noviembre a las 12:00 p. m. (hora de Colombia).
- **Descripción (pegar tal cual; ajusta las marcas a los tiempos reales del video final):**

```
Belo Llavero: una llave con cupo y reglas. Quien da la llave pone un cupo, un tope por pago y las reglas. La persona que la recibe paga desde Telegram, con la plata del dueño, y él aprueba las excepciones. La demo usa datos de ejemplo.

Prototipo de hackathon · datos simulados · no oficial de Belo.

Demo (pruébala tú): https://30x-belo-llavero.vercel.app
Código: https://github.com/NicoRLasso/30x_belo_llavero

Real: bot de Telegram, lectura del QR, reglas, IA y panel en vivo.
Simulado: Belo, la cuenta, los dólares digitales, la conversión, el pago al comercio, los QR de muestra, la verificación de identidad y la confirmación con huella o Face ID.
Visión, no demo: la pantalla de Belo para dar la llave (maqueta) y el chat como WhatsApp.
Para llevarlo a producción faltaría: verificación de identidad real, confirmación con la biometría de la app de Belo y revisión jurídica. Sería una función que Belo construiría sobre su plataforma.

Fuentes (son dos cifras distintas, no describen a las mismas personas):
- Remesas a Colombia en 2025: US$ 13.098 millones. Banco de la República, citado por La República (enero de 2026): https://www.larepublica.co/economia/cifras-de-remesas-de-los-colombianos-hacia-el-pais-en-2025-4311440
- Cuenta de personas de 15 años o más en Colombia: 57,1 % tiene cuenta en una institución financiera o con dinero móvil (encuesta 2024). Banco Mundial, Global Findex 2025. "Cuatro de cada diez sin cuenta" es un cálculo nuestro (100 menos 57,1).

Capítulos
0:00 El dato y el problema
0:29 La solución: una llave con cupo y reglas
0:52 Demo: cómo se usa, pagar con la foto de un QR
1:28 Las reglas: permiso del dueño y aviso
1:48 La IA y sus límites
2:04 La oportunidad para Belo
2:28 Pruébalo tú
```

No pongas "Voz generada con ElevenLabs": la voz es la tuya. Cada capítulo dura 10 s o más (requisito de YouTube).

## 9. Al terminar

- Pásale la URL de YouTube al orquestador (va en HackRadar y en la página de entrada).
- Pídele que vuelva a encender los avisos de espera: `pnpm esperas:encender`.

## 10. Verificación simulada (huella o Face ID al pagar)

Está activa en producción y probada en Telegram real: es obligatoria en todos los pagos. El flujo que se ve: Pagar, el bot manda "Para pagar $35.000 en Tienda Don Jose, confirma que eres tú..." con el botón "Confirmar que soy yo", se abre la página "Confirma que eres tú", botón "Confirmar con huella o Face ID" (simulado: no se lee ningún dato del celular), "Listo. Pagaste $35.000" y, en el chat, el comprobante. El enlace sirve 10 minutos y una sola vez; ninguna clave se escribe en el chat. Con la verificación encendida, la cotización dura 3 minutos.

## 11. Qué quedó fuera de esta versión

- La historia de Camilo y Gloria como apertura. Ahora son datos de ejemplo que solo se ven en pantalla en la demo (rótulo fijo T7); la voz no los nombra. Tampoco van en la solución: el bloque S presenta el producto, sin personajes.
- La cifra por género del gancho anterior (se eliminó: no se desagrega por género) y la del 4,96 % de costo de remesas.
- El bloque "El mes de Gloria" (saldo, conversión y el supuesto de costo), el chat con la IA y la acción de Congelar grabada (solo se dice que se puede).
- Los nombres de las API de Belo y "se mediría la activación y los pagos por llave" en la voz (quedan en la respuesta (c) y en el README).
- Las tarjetas K1 a K13 del guion anterior: se reemplazan por T1 a T14, R1 y M1.
- De la voz salieron: la lista de qué es real y simulado (ahora rótulos T7 y T8 y la descripción de YouTube), lo que faltaría para producción (ahora respuesta (d) y YouTube) y la línea de prototipo del cierre (ahora rótulo T14).
- Del bloque IA salió la frase sobre pruebas de ataque y su rótulo: era una afirmación demasiado fuerte para una muestra pequeña.

## 12. Indicaciones para grabarte a cámara

Tú te grabas cara y voz; después se monta sobre la demo.

**Encuadre y luz**
- Plano medio (de la cabeza a la mitad del pecho), con los ojos en el tercio superior del cuadro.
- Cámara a la altura de los ojos. Mira al lente, no a tu cara en la pantalla.
- Luz de frente (una ventana delante de ti). Nada de luz fuerte detrás.
- Fondo limpio, sin cosas que se lean.

**Audio**
- Micrófono cerca (audífonos con micrófono o el del celular a un palmo).
- Cuarto sin eco y sin ruido. Sin música.

**Cómo grabar**
- Bloque por bloque. A cámara: G, P, S y C. Solo voz pueden ser D1, D2, IA y B.
- Deja 2 s de silencio antes y después de cada toma.
- Di el número de toma antes de empezar ("G, toma dos"). Ayuda a elegir al montar.
- Si tropiezas, para y repite el bloque entero.
- Formato horizontal 16:9, a 1080p o más.

**Cómo entregar**
- Una carpeta local, un archivo por toma, con el nombre del bloque (por ejemplo `G-toma2.mp4`).
- Nada de esto va al repo.

**Antes de decir la hora de grabación de la demo**
- [ ] Vaciar el historial del chat con el bot.
- [ ] Cerrar notificaciones y las otras pestañas.
- [ ] Telegram Web abierto en el chat del bot.
- [ ] Ventana alta (el QR ocupa casi toda la altura del chat).
