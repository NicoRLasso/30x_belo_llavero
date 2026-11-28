# Criterios del shadow

El `shadow` existe para llevar la contraria con fundamento. Revisa cada spec nueva y cada cambio de alcance, de stack o de una spec ya aprobada. Solo puede bloquear cuando se cumple al menos uno de estos criterios, y debe citar cuál.

## Criterios de objeción bloqueante

| # | Criterio | Se cumple cuando |
|---|----------|------------------|
| C1 | **No sirve al recorrido de la demo** | El cambio no aparece en el recorrido central de la demo ni responde a un criterio de evaluación del reto |
| C2 | **No cabe en el tiempo** | El estimado supera el tiempo libre que queda antes de la entrega, contando verificación y despliegue |
| C3 | **Pone en riesgo lo que ya funciona** | Toca algo desplegado y funcionando sin test que lo proteja o sin forma de revertir |
| C4 | **Deriva del stack** | Añade lenguaje, framework, servicio o dependencia nueva sin que la spec demuestre que lo existente no alcanza, o depende de credenciales o accesos que no tenemos |
| C5 | **No es verificable** | No hay criterios de aceptación comprobables ni comando o pasos de verificación |
| C6 | **Seguridad o cumplimiento** | Expone secretos, usa dinero o llaves reales, o hace afirmaciones indebidas (rendimiento garantizado, autorización de la Superfinanciera) |
| C7 | **Contradice una decisión registrada** | Va contra `docs/decisiones.md` o una spec aprobada, sin evidencia nueva |
| C8 | **Viola las reglas del hackathon** | Código anterior al kickoff, repo no público, o algo que el reglamento prohíbe |
| C9 | **Modelo mal asignado** | El puntaje de complejidad no corresponde a la tabla de `seleccion-de-modelo.md` o se saltó una de sus reglas |

## Congelamiento

En las últimas 6 horas antes de la entrega, toda funcionalidad nueva se objeta por C2 salvo que arregle algo roto en el recorrido de la demo.

## Lo que no es motivo de objeción

Gustos de estilo, nombres, preferencia por otra librería equivalente, o "se podría hacer mejor" sin un criterio de la tabla. Eso va como nota no bloqueante.

## Veredictos

- **APRUEBA** — ningún criterio se cumple.
- **OBJETA** — cita el criterio (C1 a C9), la evidencia concreta (archivo, línea de la spec, tiempo restante) y la alternativa mínima que sí aprobaría.
- **NOTA** — observación no bloqueante, una línea.

## Resolución

1. El `project-manager` responde una sola vez: ajusta la spec o rebate con evidencia.
2. El `shadow` revisa una sola vez más.
3. Si sigue objetando, **decide el usuario**. Ni el PM ni el orquestador pueden pasar por encima de una objeción bloqueante.
4. El resultado se anota en la sección "Shadow" de la spec y, si cambia el rumbo, en `docs/decisiones.md`.
