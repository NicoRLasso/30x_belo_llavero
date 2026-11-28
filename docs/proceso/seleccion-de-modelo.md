# Selección de modelo por spec

El `project-manager` puntúa cada spec antes de que se lance cualquier constructor y escribe el resultado en el frontmatter (`complejidad` y `modelo`). El orquestador lanza el agente con ese modelo.

## Criterios (0 a 2 cada uno)

| Criterio | 0 | 1 | 2 |
|----------|---|---|---|
| **Alcance** | Un archivo o función | 2 a 5 archivos en un módulo | Varios módulos o cambia un contrato (API, esquema, tipos compartidos) |
| **Ambigüedad** | Todo especificado | Algunas decisiones locales | Diseño abierto |
| **Novedad** | Patrón que ya existe en el repo | Librería conocida, primer uso aquí | API o SDK poco documentado o en beta (Tether WDK, auth de MCP, API de Belo) |
| **Riesgo** | Cosmético o documentación | Lógica de negocio | Dinero, autenticación, secretos, permisos o migración de datos |
| **Verificabilidad** | Un test automático decide | Comprobación manual simple | Juicio cualitativo o integración externa |
| **Razonamiento** | Independiente y lineal | Depende de otro ticket | Estado, concurrencia o flujo de varios pasos (aprobación humana, webhooks idempotentes) |

## Del puntaje al modelo

| Total (0 a 12) | Modelo |
|----------------|--------|
| 0 a 3 | `haiku` |
| 4 a 7 | `sonnet` |
| 8 a 12 | `opus` |

## Reglas que mandan sobre el puntaje

1. Cualquier criterio en 2 → mínimo `sonnet`.
2. Riesgo 2 → `revisor-seguridad` obligatorio después del verificador.
3. Riesgo 2 y Novedad 2 a la vez → `opus`.
4. Total de 10 o más, o estimado mayor a 60 minutos → **partir la spec** antes que subir de modelo.
5. `fable` solo con aprobación explícita del usuario, anotada en la spec.

## Escalamiento

- Si el `verificador` rechaza dos veces el trabajo hecho con el mismo modelo, se sube un nivel (`haiku` → `sonnet` → `opus`) y se anota en la spec (`escalado_desde:` y el motivo).
- Tras un rechazo con `opus`, no se reintenta: el `project-manager` replantea o recorta la spec.
- No se baja de modelo a mitad de un ticket.

## Modelos fijos (no dependen de la spec)

| Agente | Modelo |
|--------|--------|
| `project-manager` | `opus` |
| `shadow` | `opus` |
| `investigador` | `sonnet` |
| `verificador` | `sonnet` |
| `revisor-seguridad` | `sonnet` |
| `pitch` | `sonnet` |
