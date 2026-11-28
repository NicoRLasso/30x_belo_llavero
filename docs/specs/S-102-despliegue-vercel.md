---
id: S-102
titulo: Despliegue continuo en Vercel con variables de entorno
estado: descartada   # fusionada en S-111 por objeción del shadow (ronda 1)
agente: constructor-backend
complejidad:
  alcance: 0
  ambiguedad: 0
  novedad: 1
  riesgo: 2
  verificabilidad: 2
  razonamiento: 1
  total: 6
modelo: sonnet
estimado_min: 30
depende_de: [S-101, tecnico-llavero §4]
paso_demo: todos (la demo corre en la URL desplegada y el webhook la necesita)
---

## Objetivo

Cada push a `main` despliega en una URL pública HTTPS de Vercel, con las variables de entorno cargadas, para que el webhook de Telegram tenga destino desde temprano.

## Fuera de alcance

Dominio propio, previsualizaciones por rama, CI en GitHub, registro del webhook (S-111).

## Requiere del usuario (bloqueante)

Proyecto de Vercel conectado a `github.com/NicoRLasso/30x_belo_llavero` y las variables de `.env.example` cargadas en Production (lista en `01-plan-ejecucion.md` §7). El constructor no crea cuentas ni maneja tokens del usuario; si falta acceso, devuelve `BLOQUEADO`.

## Criterios de aceptación

- [ ] Preset Next.js, instalación con pnpm, rama de producción `main`, Node 24 o 26 en Settings (técnico §4; supabase-js exige 22 o más, técnico §6). Anotar cuál en "Historial".
- [ ] La URL de producción responde 200 en `/` con "Belo Llavero · prototipo".
- [ ] Un commit nuevo en `main` queda "Ready" sin pasos manuales.
- [ ] Las variables de `.env.example` existen en Production **salvo `SUPABASE_DB_URL`**, que solo vive en `.env.local` (sirve para aplicar migraciones y no debe llegar a Vercel): 12 en total. Solo `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` llevan prefijo `NEXT_PUBLIC_`.
- [ ] `APP_URL` = URL de producción sin barra final.
- [ ] `README.md` con sección "Correr y desplegar": `pnpm install`, `pnpm dev`, `pnpm check`, URL de producción, y la nota de que los cambios de variables exigen redesplegar (técnico §4).
- [ ] Ningún `.env*` con valores ni `.vercel` en git.

## Verificación

```bash
curl -s -o /dev/null -w "%{http_code}\n" "$APP_URL/"            # esperado: 200
curl -s "$APP_URL/" | grep -c "Belo Llavero"                    # esperado: 1 o más
git ls-files | grep -E '^\.env|^\.vercel' ; echo "exit=$?"      # esperado: exit=1
vercel env ls production | grep -c -E 'SUPABASE|TELEGRAM|ANTHROPIC|DEMO_DUENO_ID|APP_URL|BELO_SPREAD'  # esperado: 12
vercel env ls production | grep -c SUPABASE_DB_URL              # esperado: 0
```

Commit trivial en `README.md`, push, y comprobar en Vercel que queda "Ready".
Después del `verificador`: **`revisor-seguridad` obligatorio** (regla 2) sobre la configuración de variables y el historial de git.

## Archivos y contratos

Tocar: `README.md`. Sin `vercel.json` salvo justificación en "Historial".

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 0 | Configuración y un archivo de documentación |
| Ambigüedad | 0 | Pasos fijos |
| Novedad | 1 | Vercel, primer uso aquí |
| Riesgo | 2 | Carga secretos (llave secreta de Supabase, token del bot, llave de Claude) |
| Verificabilidad | 2 | Integración externa |
| Razonamiento | 1 | Depende de S-101 |
| **Total** | **6** | Tabla: 4 a 7 → `sonnet`. Regla 1 (criterios en 2) → mínimo `sonnet`: se cumple. Regla 2 (riesgo 2) → `revisor-seguridad`. Regla 3 no aplica (novedad 1) |

## Shadow

Pendiente.

## Historial

Reutiliza S-002 (descartada).
