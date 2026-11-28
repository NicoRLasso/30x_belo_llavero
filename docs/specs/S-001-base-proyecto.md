---
id: S-001
titulo: Base del proyecto Next.js con script check
estado: descartada
agente: constructor-backend
complejidad:
  alcance: 1
  ambiguedad: 0
  novedad: 1
  riesgo: 0
  verificabilidad: 0
  razonamiento: 0
  total: 2
modelo: haiku
estimado_min: 45
depende_de: []
paso_demo: todos (base de los pasos 1 a 5)
---

## Objetivo

Dejar un proyecto Next.js con TypeScript estricto que arranca, compila y tiene `pnpm check` (typecheck, lint y tests) en verde, para que el hook de parada funcione desde el primer ticket.

## Fuera de alcance

Pantallas de producto, despliegue (S-002), Supabase, autenticación, llamadas a servicios externos.

## Criterios de aceptación

- [ ] Proyecto creado en la raíz del repo con Next.js (App Router, carpeta `src/`, alias `@/*`), TypeScript, ESLint y Tailwind, usando pnpm.
- [ ] `tsconfig.json` con `"strict": true` y `"noUncheckedIndexedAccess": true`.
- [ ] `package.json` con los scripts exactos: `dev`, `build`, `start`, `typecheck` = `tsc --noEmit`, `lint` = `eslint .`, `test` = `vitest run`, `check` = `pnpm typecheck && pnpm lint && pnpm test`.
- [ ] Vitest instalado y configurado (`vitest.config.ts`, entorno `node`, resuelve el alias `@/*`), con un test de ejemplo en `src/dominio/salud.test.ts` que pasa.
- [ ] `.nvmrc` con `26`. Campo `engines.node` solo si la tarea I-3 del `investigador` confirmó la versión que acepta Vercel; si no hay respuesta, se omite y se anota en "Historial".
- [ ] `.env.example` con las claves `ANTHROPIC_API_KEY=` y `ANTHROPIC_MODEL=`, sin valores.
- [ ] `.gitignore` existente conservado; incluye `node_modules`, `.next`, `.env*.local` y `.vercel` (añadir solo lo que falte).
- [ ] `src/app/page.tsx` muestra el texto "Cuánto llega" (marcador temporal).
- [ ] `pnpm check` termina con código 0 en menos de 60 s; `pnpm build` termina con código 0.

## Verificación

```bash
pnpm install
pnpm check; echo "exit=$?"          # esperado: exit=0
pnpm build; echo "exit=$?"          # esperado: exit=0
jq -r '.scripts.check' package.json # esperado: pnpm typecheck && pnpm lint && pnpm test
grep -E '"strict": true|"noUncheckedIndexedAccess": true' tsconfig.json | wc -l   # esperado: 2
cat .env.example                    # esperado: dos claves sin valor
scripts/check.sh < /dev/null; echo "exit=$?"  # esperado: exit=0 y sin salida de bloqueo
```

Luego `pnpm dev` y abrir http://localhost:3000: se ve "Cuánto llega".

## Archivos y contratos

Crear: `package.json`, `pnpm-lock.yaml`, `tsconfig.json`, `next.config.ts`, `eslint.config.mjs`, `postcss.config.mjs`, `vitest.config.ts`, `.nvmrc`, `.env.example`, `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/globals.css`, `src/dominio/salud.test.ts`.
Tocar: `.gitignore` (solo añadir líneas).
Sin contratos de dominio todavía.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Varios archivos de configuración de un solo módulo (la base) |
| Ambigüedad | 0 | Scripts y opciones especificados |
| Novedad | 1 | Next.js y Vitest son conocidos, primer uso en este repo |
| Riesgo | 0 | Sin dinero ni secretos; `.env.example` sin valores |
| Verificabilidad | 0 | `pnpm check` decide |
| Razonamiento | 0 | Lineal, sin dependencias |
| **Total** | **2** | Tabla: 0 a 3 → `haiku`. Ningún criterio en 2; no aplica ninguna regla de mínimo |

## Shadow

Pendiente.

## Historial

—
