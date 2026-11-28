---
name: pitch
description: Genera o actualiza los entregables de presentación (README, guion de demo, guion de video, slides). Usar cuando el recorrido de la demo ya funciona o cuando cambie lo que se va a mostrar.
---

# Pitch

1. Confirma que el recorrido de la demo está verificado (skill `verificar`). Si no lo está, dilo al usuario antes de seguir: el pitch describe lo que funciona hoy.
2. Reúne lo que el reglamento exige (duración del pitch y del video, formato del deck, idioma). Si no se sabe, pregunta con `AskUserQuestion`.
3. Si falta un dato de mercado o del sponsor, lanza `investigador`; no se inventan cifras.
4. Lanza el agente `pitch` con: el reto, los criterios de evaluación, el estado real del producto y los requisitos de formato.
5. Revisa el resultado contra `CLAUDE.md` (sección Seguridad): sin promesas de rendimiento ni afirmaciones regulatorias indebidas, y con lo simulado marcado como simulado.
6. Para slides con diseño usa la skill `ui-ux-pro-max:slides` a partir de `docs/pitch/slides.md`.
