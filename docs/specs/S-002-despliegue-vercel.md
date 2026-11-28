---
id: S-002
titulo: Despliegue continuo en Vercel
estado: descartada
agente: constructor-backend
complejidad:
  alcance: 0
  ambiguedad: 0
  novedad: 1
  riesgo: 1
  verificabilidad: 2
  razonamiento: 1
  total: 5
modelo: sonnet
estimado_min: 30
depende_de: [S-001]
paso_demo: todos (la demo se muestra desde la URL desplegada)
---

## Objetivo

Que cada push a `main` despliegue la app en una URL pública de Vercel, desde el primer día, para que el recorrido se verifique siempre contra lo desplegado.

## Fuera de alcance

Dominio propio, variables del LLM (se cargan en S-014), previsualizaciones por rama, CI con `pnpm check` en GitHub.

## Requiere del usuario (bloqueante)

- Repo en GitHub (público, por las reglas del hackathon) con `main` empujado. Hacer público el repo y el push los confirma el usuario (skill `publicar`).
- Cuenta de Vercel con acceso al repo. El constructor no crea cuentas ni maneja tokens del usuario; si falta acceso, devuelve `BLOQUEADO`.

## Criterios de aceptación

- [ ] Proyecto de Vercel conectado al repo, preset Next.js, instalación con pnpm, rama de producción `main`.
- [ ] Versión de Node del proyecto en Vercel: la que confirmó I-3 (26 si está disponible; si no, la más alta disponible, anotada en "Historial").
- [ ] La URL de producción responde 200 en `/` y muestra "Cuánto llega".
- [ ] Un commit nuevo en `main` dispara un despliegue que queda en estado "Ready" sin pasos manuales.
- [ ] `README.md` con una sección "Correr y desplegar": `pnpm install`, `pnpm dev`, `pnpm check`, y la URL de producción.
- [ ] No se sube ningún archivo `.env*` con valores ni la carpeta `.vercel`.

## Verificación

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://<url-produccion>/        # esperado: 200
curl -s https://<url-produccion>/ | grep -c "Cuánto llega"                 # esperado: 1 o más
git ls-files | grep -E '^\.env|^\.vercel' ; echo "exit=$?"                 # esperado: sin líneas, exit=1
```

Hacer un commit trivial (por ejemplo, en `README.md`), empujarlo a `main` y comprobar en el panel de Vercel que el despliegue nuevo queda "Ready" y la URL sigue respondiendo 200.

## Archivos y contratos

Crear o tocar: `README.md` (sección de despliegue). Sin `vercel.json` salvo que el preset no alcance (justificarlo en "Historial").

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 0 | Configuración y un archivo de documentación |
| Ambigüedad | 0 | Pasos fijos |
| Novedad | 1 | Vercel, primer uso en el repo |
| Riesgo | 1 | Publica la app; todavía sin secretos (las llaves llegan en S-014) |
| Verificabilidad | 2 | Integración externa: depende de la URL desplegada |
| Razonamiento | 1 | Depende de S-001 |
| **Total** | **5** | Tabla: 4 a 7 → `sonnet`. Regla 1 (un criterio en 2) exige mínimo `sonnet`: se cumple |

## Shadow

Pendiente.

## Historial

—
