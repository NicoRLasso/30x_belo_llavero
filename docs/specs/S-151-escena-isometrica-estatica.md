---
id: S-151
titulo: Escena isométrica en pixel art, versión quieta (dos cuartos y la línea de plata)
estado: verificado-auto   # verificada en navegador local con la ilustración; sin video por decisión del usuario; falta probar Probar en producción tras desplegar
agente: constructor-web
complejidad:
  alcance: 1
  ambiguedad: 2
  novedad: 1
  riesgo: 0
  verificabilidad: 2
  razonamiento: 1
  total: 7
modelo: sonnet
estimado_min: 60
depende_de: [S-149, S-150 (solo para integrar; se puede dibujar en paralelo)]
paso_demo: entrada (cuenta la historia de los pasos 1 y 2 del recorrido en una imagen)
---

## Objetivo

Una ilustración propia, en SVG dentro del repo, que cuente la historia sin palabras: a un lado, alguien en otro país da una llave desde su celular; al otro, una señora mayor paga el mercado al tendero en una tienda de barrio en Colombia, con su celular frente a un QR; los une una línea de plata, y en el celular de la señora hay un visto bueno. Esta versión quieta es a la vez el **respaldo** si la animación (S-152) no llega y la versión para `prefers-reduced-motion`.

## Antes de dibujar

El constructor carga y sigue la skill `ui-ux-pro-max:ui-ux-pro-max`. Usa los tokens de S-149 más los colores propios de la ilustración, definidos como constantes en un solo archivo. La escena vive sobre el fondo oscuro de la entrada (`noche`): la ciudad de noche se funde con él; la tienda va iluminada en tonos cálidos; el violeta y la menta aparecen solo en la llave, la línea y el visto bueno. Ninguna forma imita la "sonrisa" del logo de Belo.

## Estilo

Isométrico 2:1 en pixel art (bloques duros, `shape-rendering="crispEdges"`, paleta corta de 12 a 16 colores), al modo de los mundos sociales isométricos de los años 2000 que pidió el usuario. **Arte propio**: no se copian personajes, muebles, sprites, fuentes ni interfaz de ningún juego existente, y el código y los textos no nombran ningún juego.

- **Personajes con proporciones propias:** cuerpo y cabeza en proporción cercana a la real (cabeza alrededor de un quinto o un sexto de la altura), no la cabeza grande típica del género.
- **Ninguna fuente de píxel de terceros:** el letrero "TIENDA" se dibuja a mano con `<rect>`/`<path>`; no se usa `<text>` con fuentes de píxel ni se importa ninguna fuente.

## Inventario (fijo; el constructor decide la ejecución)

Cuarto A, "Desde otro país": ventana grande con ciudad de noche (edificios con ventanas encendidas, luna), escritorio, lámpara, silla, una persona sentada con el celular en la mano.

Cuarto B, "En una tienda de barrio, en Colombia": mostrador, estantería con productos genéricos (sin marcas reales), canasta con frutas, letrero "TIENDA" en bloques, el tendero detrás del mostrador, una señora mayor (canas) con su celular frente a un QR en un soporte sobre el mostrador.

Entre ambos: la línea de plata (color `plata` de S-149) que sale del celular de A y llega al celular de B. Sobre ella, la llave con una moneda. En el celular de B, el visto bueno.

En la versión quieta se muestra el **cuadro final**: la línea completa, la llave junto al celular de B y el visto bueno visible.

Sin banderas, sin logos, sin el nombre de Belo dentro de la ilustración, sin texto salvo "TIENDA". Los rótulos de cada cuarto van en HTML (S-150), no dentro del SVG.

## Fuera de alcance

Animación (S-152). Cambiar la estructura o los textos de la página (S-150), salvo el `viewBox` si hace falta ajustar la relación de aspecto del hueco.

## Requisitos técnicos

- Componente de servidor (sin `'use client'`), SVG en línea con un `viewBox` fijo y sin `width`/`height` en píxeles: escala con el contenedor y no provoca saltos de diseño.
- Grupos con `id` estables, que S-152 animará: `persona-afuera`, `celular-afuera`, `linea-plata`, `llave`, `senora`, `celular-tienda`, `qr-tienda`, `tendero`, `visto-bueno`. Cada personaje lleva `data-personaje`.
- Todo dibujado con `<path>` y `<rect>` agrupados (no un `<rect>` por píxel suelto), para acotar el peso.
- Sin `<image>`, sin archivos externos, sin `dangerouslySetInnerHTML`, sin librerías nuevas.
- Accesible: el SVG es `aria-hidden="true"` y el texto alternativo es `TEXTOS.escenaAlt` en el `figure` de S-150.
- Disposición: dos cuartos lado a lado desde 640 px; en celular se permite apilarlos (dos SVG, uno sobre otro, con la línea en vertical) si así se leen mejor.

## Criterios de aceptación

- [ ] La escena reemplaza el hueco de S-150 cambiando una sola importación en `Escena.tsx`.
- [ ] A 360 px de ancho, cada elemento con `data-personaje` mide al menos 40 px de alto en pantalla (Playwright, `getBoundingClientRect`).
- [ ] El HTML de `/` crece como mucho 50 KB sin comprimir y 12 KB con gzip respecto de S-150 (`curl | wc -c` y `curl | gzip -c | wc -c`).
- [ ] Lighthouse móvil: CLS ≤ 0,05; Accesibilidad ≥ 95; LCP no peor que la línea base de S-154 más 10 %.
- [ ] Ningún archivo de `src/componentes/entrada/escena/` contiene `http`, `<image`, `dangerouslySetInnerHTML`, `@font-face`, `font-family`, `<text` ni el nombre de un juego.
- [ ] Cada personaje: la cabeza mide como mucho un cuarto de su altura total (medido en el SVG o en Playwright sobre los grupos de la cabeza y del personaje).
- [ ] Revisión humana (usuario, por captura): se reconocen los dos cuartos, la persona con el celular, la señora frente al QR con el tendero, la línea y el visto bueno.
- [ ] `pnpm check` y `pnpm build` en verde.

## Verificación

```bash
pnpm check; echo "exit=$?"; pnpm build; echo "exit=$?"
grep -rniE "http|<image|dangerouslySetInnerHTML|habbo|@font-face|font-family|<text" src/componentes/entrada/escena/; echo "grep=$?"   # esperado: grep=1
pnpm start & sleep 5
curl -s localhost:3000/ | wc -c; curl -s localhost:3000/ | gzip -c | wc -c   # comparar con S-150
```

Lighthouse como en S-150. Medida de personajes y capturas a 360×800 y 1280×800 con un script de Playwright en carpeta temporal fuera del repo.

## Archivos y contratos

Crear: `src/componentes/entrada/escena/EscenaIsometrica.tsx` y, si conviene partir el dibujo, `CuartoAfuera.tsx`, `CuartoTienda.tsx`, `paleta.ts` en la misma carpeta. Tocar: `src/componentes/entrada/escena/Escena.tsx` (una importación).

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Una carpeta nueva, dos a cinco archivos |
| Ambigüedad | 2 | Inventario fijo, pero la ejecución artística es abierta |
| Novedad | 1 | Primer pixel art isométrico en SVG del repo, sin librería |
| Riesgo | 0 | Cosmético (la originalidad se controla con un criterio) |
| Verificabilidad | 2 | Juicio cualitativo, más medidas de peso y tamaño |
| Razonamiento | 1 | Depende de S-149 y del hueco de S-150 |
| **Total** | **7** | Tabla 4 a 7 → `sonnet`. Regla 1 → mínimo `sonnet` (se cumple). Estimado 60, en el límite de la regla 4 |

## Respaldo

Si no está aprobada por el verificador cuando toque grabar S-163b (o cuando el plan la recorte), se queda en la página el hueco de S-150 (dos paneles con rótulo y la línea), que ya está en `main`, y S-152 se descarta.

## Shadow

Pendiente.

## Historial

- 28-nov: tras el shadow, proporciones propias de los personajes y prohibida cualquier fuente de píxel de terceros.
