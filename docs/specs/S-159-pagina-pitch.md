---
id: S-159
titulo: Página /pitch con láminas navegables (descartada; alternativa en pitch-opciones.md)
estado: descartada
agente: constructor-web
complejidad:
  alcance: 1
  ambiguedad: 1
  novedad: 0
  riesgo: 1
  verificabilidad: 1
  razonamiento: 1
  total: 5
modelo: sonnet
estimado_min: 45
depende_de: [S-149]
paso_demo: —
---

## Motivo

El usuario decidió el 28-nov que la "URL del pitch" de HackRadar es un video en YouTube. Esta página queda como alternativa en `docs/entrega/pitch-opciones.md` (opción 1). Si el usuario la recupera, el diseño ya pensado era: una sola página sin JavaScript, cada lámina una `<section>` de alto de pantalla con `scroll-snap`, textos copiados de un `docs/pitch/slides.md` con test de igualdad y de palabras prohibidas, etiqueta de prototipo en cada lámina, imprimible a PDF.

## Historial

- 28-nov: escrita; descartada el mismo día por la decisión de formato.
