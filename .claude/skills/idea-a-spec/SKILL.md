---
name: idea-a-spec
description: Convierte el enunciado del reto o una idea en un recorrido de demo y specs pequeñas con modelo asignado, revisadas por el shadow y aprobadas por el usuario. Usar cuando se anuncia el reto, cuando se elige o cambia la idea, o cuando hay que repriorizar.
---

# De la idea a las specs

Entrada: el enunciado del reto, los criterios de evaluación si se conocen, y la idea o las ideas candidatas.

## Pasos

1. **Aclarar.** Si faltan datos que cambian el diseño (criterios del jurado, entregables, accesos o credenciales que da el sponsor), pregunta al usuario con `AskUserQuestion`. Lo que se pueda averiguar en la web va al agente `investigador`, no al usuario.
2. **Especificar.** Lanza `project-manager` con el enunciado, la idea, la hora actual y la hora de entrega. Produce `docs/specs/00-recorrido-demo.md`, las specs y el orden de ejecución.
3. **Oponer.** Lanza `shadow` sobre todo lo que produjo el PM, con la hora actual y la de entrega.
4. **Resolver.** Si hay objeciones, una sola ronda: el PM responde y el shadow revisa otra vez. Lo que siga objetado no se decide aquí.
5. **Aprobar.** Presenta al usuario una tabla: id, título, agente, complejidad, modelo, estimado, veredicto del shadow. Para cada objeción sin resolver, usa `AskUserQuestion` con la posición del PM y la del shadow como opciones.
6. **Registrar.** Cambia a `aprobada` solo las specs que el usuario aprobó. Anota en `docs/decisiones.md` las decisiones que cambian el rumbo.

## Reglas

- No lances ningún constructor desde esta skill.
- Las primeras specs siempre dejan el recorrido de la demo funcionando de punta a punta, aunque sea con datos simulados.
- Si el total de estimados no cabe en el tiempo que queda, el PM recorta antes de pedir aprobación.
