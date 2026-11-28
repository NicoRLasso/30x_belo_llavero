---
id: S-101
titulo: Base del proyecto Next.js con script check y dependencias fijadas
estado: aprobada
agente: constructor-backend
complejidad:
  alcance: 2
  ambiguedad: 0
  novedad: 1
  riesgo: 0
  verificabilidad: 0
  razonamiento: 0
  total: 3
modelo: sonnet
estimado_min: 45
depende_de: [tecnico-llavero §5, §6, §7]
paso_demo: todos (base de los pasos 1 a 6 y de la página de entrada)
---

## Objetivo

Proyecto Next.js con TypeScript estricto que arranca, compila y tiene `pnpm check` en verde, con **todas** las dependencias, scripts y nombres de variables del proyecto ya declarados, para que ningún ticket posterior tenga que tocar `package.json` ni `.env.example` (así los grupos en paralelo no comparten archivos).

## Fuera de alcance

Pantallas, Supabase, Telegram, IA, despliegue (S-111).

## Criterios de aceptación

### Automático (verificador)

- [ ] Proyecto generado **en una carpeta temporal** con todas las opciones por línea de comandos: `pnpm dlx create-next-app@latest <tmp>/llavero --ts --eslint --tailwind --app --src-dir --import-alias "@/*" --use-pnpm --no-react-compiler --yes`, y copiado a la raíz. La raíz ya tiene `.claude/`, `.githooks/`, `CLAUDE.md`, `scripts/` y `docs/`: **no se sobrescriben**; `.gitignore` se fusiona (solo se añaden líneas). Si el generador activa Cache Components, se quita de `next.config.ts` (**sin Cache Components**). Next en la última versión de parche de 16.4 (16.4.6 o posterior).
- [ ] `tsconfig.json` con `"strict": true` y `"noUncheckedIndexedAccess": true`.
- [ ] `.nvmrc` con `26` y `engines.node` = `">=22"` (supabase-js exige Node 22 o más, técnico §6; Vercel ofrece 22, 24 y 26, técnico §4).
- [ ] Dependencias, con estas versiones como mínimo (técnico §§2, 3, 6, 7): `@supabase/supabase-js` 2.119.2, `@supabase/ssr` 0.12.7, `@anthropic-ai/sdk` 1.14.0, `zod` 4.x, `sharp` 0.35.5, `jsqr` 1.4.0, `qrcode`, `@types/qrcode`. Desarrollo: `vitest`, `tsx`. **Sin** la devDependency `supabase` (las migraciones se aplican con `psql`). Sin grammY ni bibliotecas EMVCo.
- [ ] Configuración de pnpm con `onlyBuiltDependencies: ["sharp"]` (en `pnpm-workspace.yaml` o en el campo `pnpm` de `package.json`, según acepte la versión de pnpm instalada; anotar cuál), para que se compile el binario de `sharp`.
- [ ] Scripts exactos en `package.json` (los archivos de `scripts/` los crean tickets posteriores):
  - `dev`, `build`, `start`
  - `typecheck` = `tsc --noEmit`
  - `lint` = `eslint .`
  - `test` = `vitest run`
  - `check` = `pnpm typecheck && pnpm lint && pnpm test`
  - `telegram:webhook` = `tsx --env-file=.env.local scripts/telegram-webhook.ts`
  - `simular:update` = `tsx --env-file=.env.local scripts/simular-update.ts`
  - `demo:qr` = `tsx --env-file=.env.local scripts/generar-qr-muestra.ts`
  - `demo:reiniciar` = `tsx --env-file=.env.local scripts/reiniciar-demo.ts`
  - `demo:invitacion` = `tsx --env-file=.env.local scripts/crear-invitacion.ts`
  - `espacio:crear` = `tsx --env-file=.env.local scripts/crear-espacio.ts`
  - `ia:calentar` = `tsx --env-file=.env.local scripts/calentar-ia.ts`
  - `eval:bateria` = `tsx --env-file=.env.local scripts/eval-bateria.ts`
  (No hay script de migraciones: el orquestador aplica cada archivo con `psql`, `01-plan-ejecucion.md` §2.)
- [ ] `vitest.config.ts`: entorno `node`, resuelve `@/*`, incluye `src/**/*.test.ts`. Test de ejemplo `src/dominio/salud.test.ts` que pasa.
- [ ] `.env.example` con estas 13 claves, sin valores, y **en la línea anterior a cada una** un comentario `# pública` o `# secreta, solo servidor` con una frase de para qué sirve:
  `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `SUPABASE_DB_URL`, `IP_HASH_SALT`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `TELEGRAM_WEBHOOK_SECRET`, `APP_URL`, `ANTHROPIC_API_KEY`, `ANTHROPIC_MODELO_RAPIDO`, `ANTHROPIC_MODELO_REDACCION`, `BELO_SPREAD_ILUSTRATIVO`.
  (Ya no existe `DEMO_DUENO_ID`: cada visitante es su propio dueño.)
- [ ] `.gitignore` conservado; incluye `node_modules`, `.next`, `.env*.local`, `.vercel`, `supabase/.temp` (solo añadir lo que falte).
- [ ] `src/app/page.tsx` muestra "Belo Llavero · prototipo" (marcador; S-128 lo reemplaza).
- [ ] `pnpm check` y `pnpm build` terminan con código 0.

## Verificación

```bash
pnpm install
pnpm check; echo "exit=$?"                         # esperado: exit=0
pnpm build; echo "exit=$?"                         # esperado: exit=0
jq -r '.scripts.check' package.json                # esperado: pnpm typecheck && pnpm lint && pnpm test
jq -r '.scripts | keys | length' package.json      # esperado: 15
jq -r '.devDependencies.supabase // "ausente"' package.json   # esperado: ausente
ls -d .claude .githooks CLAUDE.md scripts docs     # esperado: los cinco siguen ahí
grep -cE '^[A-Z_]+=$' .env.example                 # esperado: 13
grep -B1 -E '^[A-Z_]+=$' .env.example | grep -c '^# '   # esperado: 13
grep -E '^[A-Z_]+=.+' .env.example ; echo "exit=$?"     # esperado: exit=1
grep -ri "cacheComponents" next.config.* ; echo "exit=$?"    # esperado: exit=1
scripts/check.sh < /dev/null; echo "exit=$?"       # esperado: exit=0
```

## Archivos y contratos

Crear: `package.json`, `pnpm-lock.yaml`, `tsconfig.json`, `next.config.ts`, `eslint.config.mjs`, `postcss.config.mjs`, `vitest.config.ts`, `.nvmrc`, `.env.example`, `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/globals.css`, `src/dominio/salud.test.ts`.
Tocar: `.gitignore` (solo añadir). Si `create-next-app` genera `AGENTS.md`, se conserva.
Contrato: las variables de `.env.example` son las únicas del proyecto; otra variable exige cambio de spec.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 2 | Fija el contrato de variables, scripts y dependencias que usan todos los tickets |
| Ambigüedad | 0 | Versiones, scripts y variables fijados |
| Novedad | 1 | Next 16 y Vitest, primer uso en el repo |
| Riesgo | 0 | Sin secretos (solo nombres) |
| Verificabilidad | 0 | `pnpm check` y comandos deciden |
| Razonamiento | 0 | Lineal, sin dependencias |
| **Total** | **3** | Tabla: 0 a 3 → `haiku`, pero **regla 1 (alcance en 2) → mínimo `sonnet`** |

## Shadow

Ronda 1: objeción C9 (alcance 2 por el contrato de variables) y comentario en la línea anterior. Aplicada.
Aprobada en segunda ronda; corrección menor aplicada (generador en carpeta temporal con opciones por línea de comandos, `onlyBuiltDependencies`, sin CLI de Supabase, `tsx --env-file`).

## Historial

Reutiliza S-001 (descartada).
