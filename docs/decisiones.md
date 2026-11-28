# Registro de decisiones

Una línea por decisión: fecha, decisión y motivo. El `shadow` usa este archivo para el criterio C7.

| Fecha | Decisión | Motivo |
|-------|----------|--------|
| 2026-11-27 | Lenguaje: TypeScript, Node 26, pnpm | Un solo lenguaje para web, agente, MCP y cadena; es el stack de Belo |
| 2026-11-27 | Framework, base de datos y despliegue quedan sin decidir hasta conocer el reto | El reto se revela en el kickoff; por defecto Next.js + Supabase + Vercel |
| 2026-11-27 | El modelo de cada constructor se fija en la spec con la rúbrica de complejidad | Controlar costo y calidad por ticket |
| 2026-11-27 | `project-manager` y `shadow` en Opus; investigación siempre en Sonnet | Decisión del usuario |
| 2026-11-27 | La investigación sobre Belo se incluye en el repo público | Decisión del usuario |
| 2026-11-27 | Reto elegido: Belo · Plata sin fronteras (registrado en HackRadar) | Banca agéntica sin cupos; usa la investigación y el stack; requiere repo y demo funcional |
| 2026-11-27 | Idea: app que muestra cuánto llega de verdad al mover plata entre países de LatAm (ruta por tramos, costo y tiempo), con dólares digitales como riel; la IA explica y recomienda, no ejecuta | Idea A reencuadrada tras objeción C1 del shadow; decisión del usuario |
| 2026-11-27 | Sin DIAN ni contenido tributario; foco en toda LatAm, no solo Colombia | El reto es regional y de movimiento de plata; la norma no estaba verificada |
| 2026-11-28 | Límite diario de espacios de demo: 1.000 (antes 300); se mantiene 20 por red por hora | Recomendación del revisor de seguridad: con 300 un solo visitante con varias redes podía dejar fuera al jurado |
| 2026-11-28 | La descripción del proyecto en HackRadar es la versión de intención (615 caracteres, sin ejemplos ni personajes) | Decisión del usuario |
| 2026-11-27 | Entrega **confirmada**: domingo 29 de noviembre a las 12:00 p. m. hora Colombia. Entregables obligatorios: repositorio público de GitHub, URL del pitch y URL de la demo, más nombre y descripción (hasta 5.000 caracteres). Se puede reenviar hasta el cierre | Leído en HackRadar > Mi proyecto |
| 2026-11-27 | **Idea final: Belo Llavero** (reemplaza a "Llega"): cupos con reglas para que alguien de confianza pague con tu plata por chat, sin tarjeta ni cuenta bancaria propia. Concepto y alcance en `docs/specs/concepto-belo-llavero.md` | Definida pregunta a pregunta con el usuario; el shadow puntuó Llega en 3,1 y Llavero recortado en 3,6 |
| 2026-11-27 | Alcance recortado aceptado: una historia entre países (dueño afuera, mamá en Colombia), sin voz, sin retiro, sin menores, sin caja menor | Objeciones C2 y C6 del shadow: la versión completa pedía ~30 h contra 16 a 18 |
| 2026-11-27 | Foco de la demo en Colombia con QR Bre-B (reemplaza "toda LatAm"); otros países en una lámina | Es el mercado que Belo prioriza y donde ya paga con llave Bre-B |
| 2026-11-27 | Canal: bot real de Telegram como único canal; sin chat web | Decisión del usuario: la demo funcional en Telegram es el diferencial. El shadow lo proponía como extra |
| 2026-11-27 | Sin PIN; confirmación con botón en el chat | Decisión del usuario: un PIN en la conversación expone la llave |
| 2026-11-27 | Se mantiene Supabase | Decisión del usuario; además panel y bot comparten estado |
| 2026-11-27 | La URL de la demo es una página de entrada (frase, video, "pruébalo tú" en tres pasos, QR de muestra) y cada visitante recibe su propio espacio aislado, sin registro. Reemplaza el inicio de sesión con contraseña del dueño | Decisión del usuario: varios jurados deben poder probar a la vez sin pisarse |
| 2026-11-27 | Espacio por visitante con sesión anónima de Supabase; límites de creación, caducidad a 72 h y limpieza; la URL no se publica antes de tener esos límites verificados | Recomendación del shadow (reusa RLS y tiempo real); la cookie firmada propia quedó objetada |
| 2026-11-27 | El orquestador puede construir de noche specs aprobadas, con las condiciones del shadow: sin cambios de alcance, nada a `main` sin `check` en verde, sin tocar Vercel ni Supabase, un escalamiento por ticket, revisor de seguridad igual, e informe en la mañana | Decisión del usuario; adelanta el Hito 1 del sábado ~17:00 al sábado ~13:00 |
| 2026-11-27 | Marca: bot "Llavero (demo)" y panel sin logo oficial, con la etiqueta "Prototipo · datos simulados · no oficial de Belo"; el proyecto se llama Belo Llavero en el pitch | Decisión del usuario; evita confundirse con un producto oficial |
| 2026-11-27 | Historia de la demo: Camilo en Houston, Gloria en Pereira; cupo de $800.000 al mes, tope de $150.000 por pago; costo de conversión 1% ilustrativo | Decisión del usuario; Belo no publica su costo de conversión a pesos colombianos |
| 2026-11-27 | La categoría del comercio sale del código MCC del QR con una tabla propia, sin IA; se elimina la tasa de cambio en vivo (TRM fija y etiquetada) | El MCC es obligatorio en el QR Bre-B; la tasa en vivo cambiaría las cifras del guion |
| 2026-11-28 | Las 28 specs de Belo Llavero (S-101 a S-129, sin las descartadas) quedan **aprobadas** para construir | Aprobación del usuario tras la segunda ronda del shadow ("aprueba con 8 correcciones menores", ya aplicadas) |
| 2026-11-28 | Push a `main` autorizado para el commit inicial y para la construcción nocturna, cada uno con `check` en verde | Decisión del usuario; Vercel despliega desde `main` |
| 2026-11-28 | Límite de espacios de demo: 20 por IP por hora y 300 por día | Decisión del usuario; varios jurados pueden compartir la red del evento |
| 2026-11-28 | Construcción en worktrees con un máximo de 5 agentes a la vez; la pieza siguiente puede arrancar sin esperar al verificador de la anterior, pero nada entra a `main` sin verificación aprobada y `check` en verde | Decisión del usuario para ganar tiempo en el camino crítico |
| 2026-11-28 | Las pruebas nocturnas pueden escribir al chat de Telegram del usuario | Decisión del usuario; adelanta las pruebas reales del bot |
| 2026-11-28 | Proyecto de Supabase en us-west-2 (no us-east-1); conexión por el pooler en modo sesión; `psql` instalado con Homebrew; un solo proyecto en Vercel (`30x-belo-llavero`) | Estado real del entorno tras cargar las credenciales |
| 2026-11-28 | Sin GCP: se mantiene Vercel, Supabase y la API de Claude directa | Decisión del usuario; el recurso escaso es el tiempo, no el costo |
| 2026-11-28 | Tras las pruebas en Telegram real se abre un segundo lote de specs (S-130 a S-148): valor escrito resaltado y con formas comunes, ayuda siempre a la mano, mensaje de pago simple, respuesta a audios, correcciones de las pruebas y condiciones de seguridad | Pedido del usuario; el recorrido funciona pero no es claro para una persona mayor |
| 2026-11-28 | Los avisos de espera y cierre del bot son **obligatorios** para la entrega: recordatorio a los 5 minutos y cancelación a los 15 | Decisión del usuario, contra la recomendación del project-manager de dejarlos para la lámina |
| 2026-11-28 | La frase del paso 3 se cambia por una que sí llegue a la IA, elegida con pruebas contra el modelo real | Decisión del usuario; la frase anterior la resolvían palabras clave y el guion decía que la entendía Claude |
| 2026-11-28 | El texto de entrada pasa a "sobre la cuenta del dueño" (sin "verificada") | Decisión del usuario; contradecía la sección de qué es simulado |
| 2026-11-28 | Lote 2 **aprobado** para construir: S-130 a S-138 y S-140 a S-148. S-139 (reserva de espacios para el jurado) no se hace | Aprobación del usuario tras la revisión del shadow (16 aprobadas, 8 con correcciones menores ya aplicadas) |
| 2026-11-28 | Los avisos de espera y cierre (S-145 a S-147) se construyen **sin corte horario**, pese a la objeción bloqueante del shadow (C1, C2, C3) | Decisión del usuario; se mitiga con 5 y 15 minutos y un interruptor para apagar la tarea programada |
| 2026-11-28 | Disparador de los avisos: Supabase pg_cron + pg_net con el secreto en Vault | En Vercel Hobby no se puede ejecutar cada minuto; ver `docs/research/disparador-programado.md` |
| 2026-11-28 | Las pruebas de punta a punta en Telegram real las hace un agente Opus, no la sesión principal | Decisión del usuario |
| 2026-11-28 | La página de entrada usa una paleta inspirada en la de Belo (tema oscuro, violeta, menta, Inter), sin su logo ni la "sonrisa", y con la etiqueta de prototipo no oficial visible. Matiza la decisión de marca del 27-nov | Decisión del usuario: la entrada se veía mal; valores leídos del sitio público de Belo (`docs/research/belo-marca-y-pitch.md`) |
| 2026-11-28 | La escena de la entrada es arte propio en pixel art isométrico; no copia personajes, muebles ni interfaz de ningún juego | Pedido del usuario ("tipo Habbo") con el límite de no imitar un juego existente |
| 2026-11-28 | El pitch es un video en YouTube que sube el usuario; además hay un video corto de "cómo funciona" en la entrada. Se descartan las láminas y la página `/pitch` (S-158, S-159) | Decisión del usuario |
| 2026-11-28 | Los videos los producen los agentes: grabación de la pantalla del Mac del usuario mientras un agente conduce la demo, edición con ffmpeg (instalado con Homebrew) y voz generada con ElevenLabs (clave en `.env.local`) | Decisión y autorización del usuario; la hora de grabación la fija él |
| 2026-11-28 | Licencia del repositorio: MIT. `docs/informe-noche.md` se mueve a `docs/proceso/` como registro histórico | Decisión del usuario |
| 2026-11-28 | Los avisos de espera están activos en producción (pg_cron + pg_net, secreto en Vault); se apagan con `pnpm esperas:apagar` antes de grabar o presentar | El usuario creó el secreto en Vercel y en Vault; migración aplicada y verificada con tres respuestas 200 |
| 2026-11-28 | El pitch lo graba y lo narra el usuario; los agentes solo entregan el guion (`docs/pitch/guion-pitch-para-grabar.md`). La página de entrada va sin video. Se descartan S-161, S-163a, S-163b, S-164 y S-165; la voz generada con ElevenLabs queda sin usar | Decisión del usuario; quita la grabación de su pantalla y unas tres horas de producción |
| 2026-11-27 | Repositorio: `github.com/NicoRLasso/30x_belo_llavero`, público desde el inicio | Regla del hackathon y reto extra Construye en Público |
