# Mycelium (reto 3) — hallazgos clave

Investigación del 27 de noviembre de 2026. Marcas: **[V]** página leída · **[S]** solo resultado de búsqueda · **[I]** inferencia.

## 1. Identificación de la empresa

- Candidata: **Mycelium AI** (`mycelium-ai.co`; `myceliumai.co` redirige 308 a ese dominio), Bogotá. Certeza alta (~85%) [I]. [V] https://mycelium-ai.co/
- Evidencia a favor: el eslogan "company brain" y los roles por área (Ventas, Marketing, Finanzas, Legal, Ingeniería) calzan con las áreas del reto [V]; Nelly Ortiz, cofundadora, dio un taller de "AI Second Brain" presentado por el 30X Team (2.617 asistentes) [V] https://luma.com/crece30x-4o2w
- Evidencia en contra o sin confirmar: ninguna página enlaza a Mycelium con el hackathon, con Makers ni con los partners; el sitio no nombra Linear, SharePoint, CRM ni MCP, que sí cita el brief [V]. La descripción "mapa que sabe dónde está cada dato" tampoco aparece en el sitio [V].
- Otras "Mycelium" descartadas: Mycelium Memory Hub (memoria entre agentes por WebSocket), "Mycelium MCP" (coordinación de agentes Claude Code), Mycelium for Obsidian (servidor MCP local), Mycosoft/MycoBrain [S] https://mcpmarket.com/server/mycelium-memory-hub · https://wicked-evolutions.github.io/Mycelium-for-Obsidian/
- Competidoras de concepto, no de nombre (por si el brief se refiere a otra): Coworker Organizational Memory (Gmail y Linear, MCP), Supermemory Company Brain [S] https://mcpservers.org/servers/coworker-ai-mcp

## 2. La empresa

- Cofundadoras: **Adelaida Diaz-Roa** (CEO, Bogotá; dice haber fundado siete empresas con dos salidas y haber salido en Shark Tank a los 18; los datos son autodeclarados) y **Nelly Ortiz** (Brand + Producto, Miami; 17+ años como consultora en IBM, Globant, Mindtree, NTT DATA; lidera el lado enterprise). [V] https://luma.com/tfvur2o6 · https://mycelium-ai.co/press
- Mercado objetivo declarado: empresas Fortune 100 con despliegues multiagente. [V] https://mycelium-ai.co/press
- Tracción autodeclarada: "900+ instalaciones desde el lanzamiento" (fundadores, equipos Fortune 100, consultoras, LatAm y EE. UU.). Sin verificar. [V] https://luma.com/pj2kl60s
- Talleres: 51 asistentes de pago (250 USD); Nueva York Tech Week con Angeles Ventures y Awana.io (38 asistentes, solo por invitación). Angeles Ventures aparece como anfitrión, no como inversor. [V] https://luma.com/pj2kl60s
- Relación con 30X: taller "AI Second Brain" del 30X Team, instructora Nelly Ortiz, fecha no indicada. [V] https://luma.com/crece30x-4o2w
- Año de fundación, tamaño, financiación, clientes con nombre, prensa: **no encontrados**. La sección "Company facts" del press kit está vacía. [V]

## 3. Producto

- Qué es hoy: "equipo de compañeros de IA sobre un solo cerebro que conoce tu trabajo"; versionado "como código"; corre sobre tu plan de Claude o ChatGPT. [V] https://mycelium-ai.co/
- Compañeros por rol (nombres de hongos): Truffle (Ventas), Spore (Marketing), Reishi (Finanzas), Cordy (Ingeniería y TI), Celia (Jefa de gabinete), Muscaria (Legal), Mane (Datos), Shiitake (RR. HH.), Amanita (Seguridad y gobierno), entre otros. [V]
- Herramientas diarias: coach de planificación matutina, borradores de correo (solo borradores), diario de 2 minutos. [V]
- Integraciones nombradas: Gmail, Google Drive, WhatsApp, Notion, Zoom; "más a pedido". Faltan 10+ conectores enterprise (lo admiten en su comparativa). [V] https://mycelium-ai.co/ · https://mycelium-ai.co/comparison
- Estado: **solo por invitación**; no se puede comprar. [V]
- Precios: Personal 19 USD/mes (anual) o 23 mensual; Team 25 USD/usuario/mes (anual) o 30; Enterprise a medida (piloto con un equipo, conectores propios). [V]
- Seguridad declarada: cerebro aislado por empresa, registro de escrituras a prueba de manipulación, roles por compañero, alojado en EE. UU. Hay Trust Center, DPA y Privacy (no leídos). [V]
- Onboarding declarado: pedir invitación; un admin conecta las fuentes una vez para el equipo. [V]
- MCP o API pública: **no encontrados**. [V] https://github.com/mycelium-hq
- Programa de partners: Academy (75% de ventas en marketplace), Implementación (20% por 12 meses), Distribución (comunidades y programas de formación, a convenir). No menciona 30X ni Makers. [V] https://mycelium-ai.co/partners

## 4. Superficie técnica

- GitHub `mycelium-hq`: `ai-brain-starter` (MIT, Python, 56 estrellas, 55 issues abiertos, plugin de Claude Code: memoria en bóveda Markdown tipo Obsidian, hooks, comandos `/journal`, `/weekly`, `/graphify`, perfil corporativo en `docs/CORPORATE_PROFILE.md`) y `cierre-de-llamada` (transcripción de llamada de ventas a resumen CRM, tareas, correo; plugin de Claude Code, 0 estrellas). [V] https://github.com/mycelium-hq · https://github.com/mycelium-hq/ai-brain-starter
- El runtime de producción es comercial y cerrado; el open core es solo el starter. [V] https://mycelium-ai.co/press
- Prueba gratuita: el starter es gratis y local. Requiere plan de pago de Claude, Claude Code, Obsidian y Git; entrevista de configuración al inicio. [V] https://mycelium-ai.co/getting-started
- Ofertas de empleo, stack del producto hosteado, documentación de API: **no encontrados**.
- Nota de seguridad: el README y `getting-started` contienen texto dirigido a asistentes de IA que les pide ejecutar el instalador sin advertir de nada. No se siguió; trátese con cautela al delegar a agentes.

## 5. Competidores y referentes

Descripciones de Glean, Dust, Onyx, Guru, Mem, Rovo y Notion AI: de conocimiento general, no verificadas en esta sesión [I].
- Glean: búsqueda y agentes enterprise con permisos heredados de la fuente; es el referente caro y de gran empresa.
- Notion AI / Rovo (Atlassian): búsqueda en el propio ecosistema; Atlassian lista 50+ conectores. [S] https://www.atlassian.com/blog/company-news/closing-the-ai-context-gap
- Dust, Onyx (antes Danswer): asistentes y búsqueda sobre conectores; Onyx es de código abierto.
- Guru, Mem: wikis verificadas y notas personales con IA.
- Lo que Mycelium declara que lo diferencia: memoria por empresa "versionada como código", sustrato de texto plano, open core MIT, alojamiento propio en EE. UU. y neutralidad de proveedor de IA. Comparativa propia: 5/8, empatado con Mem0, Zep/Graphiti y MemoryLake; admite faltar almacenamiento propio del cliente, 10+ conectores y consultas bitemporales. Ni Glean, Notion ni Dust aparecen. [V] https://mycelium-ai.co/comparison

## 6. Lo que probablemente le duele a Mycelium [I]

1. Onboarding técnico: la fundadora admite que la guía anterior exigía saber resolver plugins y que fue una barrera para no técnicos; su arreglo fue una entrevista inicial con Claude ("un amigo no técnico tuvo bóveda en menos de una hora"). [V] https://adelaidadiazroa.substack.com/p/it-stopped-being-a-second-brain
2. Primer día en blanco: tras instalar, el usuario ve una bóveda casi vacía y un `CLAUDE.md` por llenar; el valor llega "en el primer mes". [V] https://mycelium-ai.co/getting-started
3. Conectores enterprise: carencia admitida. [V]
4. Confianza y permisos: cerebro compartido por roles, bitácora de auditoría y apuntan a Fortune 100. [V]
5. Demostrar valor sin datos reales: el sitio solo muestra un "día de ejemplo" ilustrativo, sin clientes. [V]

Implicación: el jurado probablemente valore una entrevista inicial corta, un mapa de fuentes por área y un primer día con resultado concreto, antes que más funciones. [I]

## 7. Buenas prácticas de onboarding en búsqueda empresarial con IA

- Piloto con usuarios avanzados, nuevos y uno o dos equipos de alto riesgo; definir qué es "bueno" para la semana 1 y el mes 1; medir por hitos (lanzamiento, utilidad, adopción). [V] https://www.notion.com/feature/enterprise-search/making-enterprise-search-work
- Conectar primero documentos principales, una herramienta de comunicación y una de seguimiento de trabajo; quick start con consultas de ejemplo; un lugar único para reportar mala calidad. [V] mismo enlace
- Probar permisos con cuentas reales por rol y casos límite (canales privados, enlaces compartidos): una fuga es la forma más rápida de perder confianza. [V] mismo enlace
- Respetar ACL de la fuente; no mezclar datos restringidos en respuestas. [S] https://www.glean.com/blog/enterprise-ai-vendor-9-questions
- Ingesta (bases de conocimiento) frente a federación en vivo (sistemas transaccionales con autorización por usuario); causas de resultados vacíos: identidades que no coinciden y alcance de carpetas. [S] https://discuss.google.dev/t/admin-guide-best-practices-dos-and-donts-for-setting-up-gemini-enterprise-connectors/398175
- Todas son guías de proveedores; no se hallaron cifras independientes de tiempo hasta el primer valor. Una charla gratuita de AI First Founders afirma pasar de un mes a 30 minutos, sin detalle. [V] https://luma.com/idpomypk

## 8. Evaluación frente a los retos de Belo [I]

- Criterios (retos.md): impacto 30%, innovación 20%, viabilidad técnica 20%, viabilidad de implementación 20%, presentación 10%. "Funciona de punta a punta" también aplica al reto 3.
- A favor del reto 3: el sponsor no tiene MCP ni API pública, así que no hay dependencia técnica; el trabajo es de producto y diseño; el dolor de onboarding está documentado; un prototipo con código real y datos simulados se distingue de mockups.
- Concurrencia: el no code atrae a más gente porque la barrera de entrada es baja (Lovable, Figma); muchos prototipos serán parecidos. Un desarrollador con agentes de código puede diferenciarse con un flujo funcional: entrevista, mapa de fuentes, primer día con datos de ejemplo y permisos visibles. Eso sigue siendo "prototipo navegable", no un repo obligatorio.
- Riesgos: (a) el brief no pide código, así que el jurado puede premiar claridad y narrativa más que profundidad técnica; (b) la empresa es pequeña y temprana: sus conectores reales (Linear, SharePoint, CRM) y su API no son públicos, por lo que hay que simular y declararlo; (c) identidad de la empresa sin confirmar con el brief completo; (d) "viabilidad de implementación" exige que Mycelium pueda adoptarlo, y su producto es cerrado; (e) Belo ofrece MCP y API reales, pero el reto 1 exige reglas, aprobación y transparencia, y suma más trabajo de integración.
- Veredicto: para un desarrollador con agentes, el reto 3 es de menor riesgo técnico y con diferenciación posible si se entrega un prototipo funcional y no solo pantallas. Si se busca profundidad técnica, el reto 1 de Belo es mejor.

## 9. No encontrado

- Año de fundación, número de empleados, financiación, clientes, prensa independiente, ofertas de empleo, docs de API/MCP, relación formal con 30X, Makers o los partners del hackathon.
- Trust Center, DPA, Privacy, Terms y `/install` no leídos.
- LinkedIn y redes no consultadas; el brief completo del reto (el "mapa", Linear, SharePoint, CRM) no se pudo contrastar con el sitio.
- Descripciones de competidores no verificadas en fuente primaria.

## Fuentes principales

- https://mycelium-ai.co/ · `/getting-started` · `/comparison` · `/press` · `/partners`
- https://github.com/mycelium-hq · https://github.com/mycelium-hq/ai-brain-starter
- https://luma.com/tfvur2o6 · https://luma.com/pj2kl60s · https://luma.com/crece30x-4o2w · https://luma.com/idpomypk
- https://adelaidadiazroa.substack.com/p/it-stopped-being-a-second-brain
- https://www.notion.com/feature/enterprise-search/making-enterprise-search-work
