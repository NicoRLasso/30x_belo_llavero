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
| 2026-11-27 | Repositorio: `github.com/NicoRLasso/30x_belo_llavero`, público desde el inicio | Regla del hackathon y reto extra Construye en Público |
