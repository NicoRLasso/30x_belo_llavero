---
id: S-015
titulo: Pulido visual y de textos para la demo
estado: descartada
agente: constructor-web
complejidad:
  alcance: 2
  ambiguedad: 1
  novedad: 0
  riesgo: 1
  verificabilidad: 2
  razonamiento: 0
  total: 6
modelo: sonnet
estimado_min: 45
depende_de: [S-007, S-008, S-009, S-011]
paso_demo: 1 a 5 (presentación)
---

## Objetivo

Que el recorrido se vea ordenado y confiable en pantalla grande y en móvil, que las etiquetas de origen de los datos se entiendan solas y que todos los textos cumplan las reglas de `00-recorrido-demo.md` §5.

## Fuera de alcance

Funcionalidad nueva, librerías de componentes, animaciones complejas, cambios en `src/dominio`, `src/belo`, `src/tasas`, `src/explicacion` o `src/app/api`.

## Criterios de aceptación

- [ ] La pantalla principal sigue el orden del recorrido: aviso del pago → número final → tramos → "Con otras opciones" → "Qué te conviene" → "Revisar y aprobar".
- [ ] El número final es el elemento de mayor tamaño de la pantalla principal.
- [ ] Las cuatro insignias tienen colores distintos y una leyenda breve "Qué significa cada etiqueta" (en vivo, publicado, ilustrativo, respaldo), visible sin pasar el cursor.
- [ ] Botón "Reiniciar demo" también en el pie de página (usa `obtenerBelo().reiniciar()`), con confirmación.
- [ ] `metadata` de la app: título "Cuánto llega · prototipo de modo transparente para Belo" y descripción de una línea.
- [ ] Todas las páginas (`/`, `/aprobar`, `/recibo/[id]`, `/historial`) sin desplazamiento horizontal a 375 px.
- [ ] Todos los campos con `label`; foco visible con teclado; botones con texto, no solo íconos.
- [ ] Contraste suficiente: la auditoría de accesibilidad de Lighthouse en `/` da 90 o más.
- [ ] Revisión de textos: ninguna palabra de `PALABRAS_PROHIBIDAS` en `src/app` ni `src/componentes`; los textos hablan de "costo de conversión" y "diferencia frente a la tasa de referencia".
- [ ] `pnpm check` en verde.

## Verificación

```bash
grep -RniE "rendimiento|rentabilidad|interés|intereses|garantiza|cepo|blue|paralelo|superfinanciera|autorizado|regulado|comisión oculta" src/app src/componentes ; echo "exit=$?"   # esperado: exit=1 (sin coincidencias)
pnpm check; echo "exit=$?"
```

1. En la URL desplegada, recorrer los 5 pasos de `00-recorrido-demo.md` en escritorio y en modo móvil de 375 px: sin barra horizontal en ninguna página.
2. Lighthouse (DevTools) sobre `/`, categoría Accesibilidad: 90 o más.
3. Recorrer la pantalla principal solo con el teclado: se llega a todos los controles y el foco se ve.
4. Leer la leyenda de etiquetas sin pasar el cursor.

## Archivos y contratos

Tocar: `src/app/layout.tsx`, `src/app/globals.css`, `src/componentes/*`, `src/app/aprobar/page.tsx`, `src/app/recibo/[id]/page.tsx`, `src/app/historial/page.tsx`. Crear si hace falta: `src/componentes/LeyendaEtiquetas.tsx`. Sin cambios de contratos.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 2 | Toca varias páginas y componentes |
| Ambigüedad | 1 | Diseño con margen, acotado por la lista de criterios |
| Novedad | 0 | Tailwind ya en uso |
| Riesgo | 1 | Revisión de textos de cumplimiento |
| Verificabilidad | 2 | Juicio cualitativo sobre la presentación |
| Razonamiento | 0 | Independiente |
| **Total** | **6** | Tabla: 4 a 7 → `sonnet`. Regla 1 (dos criterios en 2) exige mínimo `sonnet`: se cumple |

## Shadow

Pendiente.

## Historial

—
