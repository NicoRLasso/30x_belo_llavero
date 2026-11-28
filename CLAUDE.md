# Hackathon 30X — sponsor Belo

Entrega: 29 de noviembre de 2026. Demo Day: 30 de noviembre y 1 de diciembre.
Reglas del evento: repo público, herramientas de IA permitidas, el proyecto empieza después del kickoff (27 de noviembre).
Contexto del sponsor: `docs/research/belo-key-findings.md`.

## Stack

- Lenguaje: **TypeScript** estricto, Node 26, pnpm. Un solo lenguaje para web, agente, MCP y cadena; es el stack de Belo.
- Framework, base de datos y despliegue: **sin decidir** hasta conocer el reto. Opción por defecto: Next.js + Supabase + Vercel. Plan B para MCP con estado: Cloudflare Workers.
- Cuando exista `package.json`, debe tener un script `check` (typecheck + lint + tests). El hook de parada lo corre solo.

## Roles

La sesión principal **orquesta**: no investiga ni construye directamente, delega.

| Agente | Modelo | Rol |
|--------|--------|-----|
| `project-manager` | opus, siempre | Convierte el reto en specs y asigna el modelo de cada una |
| `shadow` | opus | Se opone a specs y cambios, solo con los criterios de `docs/proceso/criterios-shadow.md` |
| `investigador` | sonnet, siempre | Búsqueda web y documentación |
| `constructor-web` | el de la spec | Interfaz |
| `constructor-backend` | el de la spec | API, datos, MCP, webhooks, cadena |
| `verificador` | sonnet | Verificación independiente contra la spec |
| `revisor-seguridad` | sonnet | Secretos y fallos de seguridad |
| `pitch` | sonnet | README, guion de demo, slides |

## Reglas de trabajo

1. **Nada se construye sin spec** en `docs/specs/`, aprobada por el usuario. Plantilla: `docs/specs/_plantilla.md`.
2. **El modelo va en la spec** (`modelo:`), calculado con `docs/proceso/seleccion-de-modelo.md`. Al lanzar un constructor, pasar ese modelo como parámetro `model` del agente. No usar Fable en subagentes sin aprobación explícita del usuario.
3. **El shadow revisa** cada spec nueva y cada cambio de alcance, stack o spec ya aprobada. Una objeción bloqueante sin resolver la decide el usuario, nunca el PM ni el orquestador.
4. **Demo primero:** el recorrido central funciona de punta a punta y desplegado antes de añadir nada.
5. **Nadie verifica su propio trabajo:** todo ticket pasa por `verificador` antes de marcarse `hecho`.
6. Decisiones que cambian el rumbo se anotan en `docs/decisiones.md` (una línea, con fecha y motivo).
7. Preguntas al usuario: siempre con `AskUserQuestion`.

## Flujos

- Reto a specs: skill `idea-a-spec`.
- Construir un ticket: skill `construir`.
- Compuerta de verificación: skill `verificar`.
- Publicar (manual): skill `publicar`.
- Entregables de presentación: skill `pitch`.

## Seguridad

- Nunca dinero real ni llaves de mainnet: solo testnets, sandboxes y datos simulados.
- Secretos solo en `.env.local` (ignorado por git). `.env.example` lleva los nombres, sin valores.
- En textos y pitch: no prometer rendimiento sobre stablecoins en pesos ni afirmar que Belo está autorizado por la Superfinanciera.

## Commits

Conventional commits (`feat:`, `fix:`, `docs:`, `chore:`), como usa Belo. Hooks de git en `.githooks/` (activar con `git config core.hooksPath .githooks`).
