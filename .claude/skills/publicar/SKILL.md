---
name: publicar
description: Lista de salida antes de hacer público el repo, desplegar la versión de entrega o enviar el proyecto. Solo se ejecuta cuando el usuario la invoca.
disable-model-invocation: true
---

# Publicar

Cada paso que cambia algo fuera de esta máquina (crear o hacer público el repo, `git push`, desplegar a producción, enviar el formulario) se confirma con el usuario antes de ejecutarlo.

## Lista

1. **Árbol limpio:** `git status` sin cambios sueltos; `pnpm check` en verde.
2. **Secretos:** lanza `revisor-seguridad` sobre el árbol y el historial completo. Con veredicto `NO APTO`, detente. Si hay un secreto en el historial, hay que rotarlo: borrarlo del código no basta.
3. **Recorrido:** ejecuta la skill `verificar` sobre el recorrido completo contra la URL desplegada.
4. **README:** existe, tiene el enlace a la demo, los pasos para probarla, y dice qué es real y qué es simulado.
5. **Variables de entorno:** `.env.example` completo y sin valores; las de producción están cargadas en el proveedor de despliegue.
6. **Reglamento:** repo público, entregables exigidos (video, deck, URL, formulario) presentes y dentro del plazo.
7. **Publicar:** tras la confirmación del usuario, push y despliegue final. Anota la URL y el commit entregado en `docs/decisiones.md`.
8. **Después del despliegue:** abre la URL final en una ventana privada y recorre la demo una vez más.

## Reporte

Tabla con cada punto: correcto, falló o no verificado, con la evidencia.
