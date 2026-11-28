---
name: construir
description: Ejecuta una o varias specs aprobadas: lanza el constructor con el modelo que indica la spec, pasa por el verificador y escala de modelo si hace falta. Usar para implementar tickets de docs/specs/.
---

# Construir un ticket

Entrada: uno o varios ids de spec en estado `aprobada`.

## Pasos por spec

1. **Leer el frontmatter.** Toma `agente`, `modelo`, `depende_de` y `complejidad.riesgo`. Si el estado no es `aprobada` o una dependencia no está `hecho`, detente.
2. **Lanzar el constructor** indicado en `agente`, pasando como parámetro `model` el valor de `modelo` de la spec. El encargo lleva solo el id de la spec y la instrucción de leerla. Marca la spec `en-curso`.
3. **Verificar.** Marca `en-verificacion` y lanza `verificador` con el id de la spec. No le pases el resumen del constructor.
4. **Según el veredicto:**
   - `APROBADO` → si `riesgo` es 2, lanza `revisor-seguridad` sobre los archivos tocados; con hallazgos críticos o altos, vuelve al paso 2 con esos hallazgos. Si no, marca `hecho`.
   - `RECHAZADO` → anota el motivo en "Historial" y relanza el constructor con los motivos del rechazo. Al segundo rechazo con el mismo modelo, sube un nivel (`haiku` → `sonnet` → `opus`), anótalo en la spec (`escalado_desde`) y relanza. Tras un rechazo con `opus`, detente y devuelve la spec al `project-manager`.
   - `BLOQUEADO` → informa al usuario qué falta (credencial, acceso, servicio).
5. **Commit** con conventional commits citando el id de la spec, solo si el usuario pidió que se hagan commits.

## Paralelo

Specs sin dependencias entre sí y sin archivos en común pueden lanzarse a la vez, cada constructor en su propio worktree (`isolation: worktree`). Si comparten archivos, van en serie.

## Reglas

- Nunca uses `fable` para un constructor sin aprobación explícita del usuario.
- Si durante la construcción aparece la necesidad de cambiar el alcance, el stack o una spec aprobada, no lo hagas: pasa el cambio por `project-manager` y `shadow`.
- El orquestador no arregla código a mano entre rondas: relanza al constructor.
