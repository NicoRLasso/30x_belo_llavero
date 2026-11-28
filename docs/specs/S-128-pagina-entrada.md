---
id: S-128
titulo: Página de entrada de la demo - frase, video, "Pruébalo tú" y qué es real
estado: verificado-auto   # falta: navegador real (botón Probar, Copiar código, 360 px) y el video (Hito 2)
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
estimado_min: 40
depende_de: [S-108, S-110a, S-110b, S-120]
paso_demo: entrada (lo primero que ve el jurado en la URL de la demo)
---

## Objetivo

Que la URL de la demo abra una página que explique el producto en una frase, muestre el video del recorrido cuando exista, y deje a cualquier jurado probarlo por su cuenta en tres pasos, con su propio espacio. Decisión del usuario (`docs/decisiones.md`, 27-nov).

## Fuera de alcance

El video (lo graba `pitch` con el usuario), el panel (S-119 a S-121), el recuadro "Pruébalo tú" dentro del panel (S-120).

## Contenido de `/` (`src/app/page.tsx`)

1. Título "Belo Llavero" y la frase: "Dale a tu mamá una llave para pagar con tu plata, desde Telegram, con las reglas que tú pones."
2. Etiqueta literal y visible: **"Prototipo de hackathon · datos simulados · no oficial de Belo"**.
3. Video: si `src/entrada/config.ts` tiene `URL_VIDEO`, un `<iframe>` o `<video>`; si está vacío, el recuadro "Video del recorrido: próximamente".
4. **Pruébalo tú**, en tres pasos:
   1. "Abre el panel como Camilo, el dueño." Botón **Probar** → Server Action `probar()` (S-110a) → `/panel`.
   2. "Abre el bot de Telegram como Gloria, la mamá." (Se hace desde el recuadro "Pruébalo tú" del panel, que da el enlace de ese espacio; aquí solo se explica.)
   3. "Fotografía desde la pantalla uno de los QR de muestra." Enlace a `/demo/qr`.
5. Con `?lleno=1` (S-110b): se ocultan los pasos y queda solo el video con "Hoy ya se crearon muchos espacios de prueba; mira el recorrido en video."
6. **Qué es real y qué es simulado**: tabla corta. Real: bot de Telegram, lectura del QR con el formato público de Bre-B, reglas, aprobación del dueño, IA con barandas, tiempo real. Simulado: la cuenta Belo, los dólares digitales, la conversión y el pago al comercio; los QR son de muestra; el costo de conversión (1%) es ilustrativo; la verificación de identidad es simplificada.
7. Pie: enlace a `https://github.com/NicoRLasso/30x_belo_llavero` y la fuente del 4,96% con "fecha del dato no indicada" si se menciona.

## `/demo/qr` (página de S-108)

Se añade a cada QR un botón **Copiar código** que copia su cadena (para el respaldo de pegar el código en Telegram). Único cambio en ese archivo.

## Criterios de aceptación

### Automático (verificador)

- [ ] `curl $APP_URL/` contiene literalmente "Prototipo de hackathon · datos simulados · no oficial de Belo", "Pruébalo tú", "Video del recorrido: próximamente" (mientras no haya video), el enlace al repositorio y "Qué es real y qué es simulado".
- [ ] `curl "$APP_URL/?lleno=1"` no contiene el botón Probar.
- [ ] `curl $APP_URL/demo/qr` contiene 4 veces "Copiar código".
- [ ] Test de palabras prohibidas (`buscarPalabrasProhibidas`, S-104) sobre los textos de la página: ninguna.
- [ ] El texto no contiene "agente" para referirse al bot.
- [ ] `pnpm check` en verde.

### Humano (usuario, antes del primer envío)

- Abrir la URL en el celular y en el portátil: se entiende en 10 segundos qué es y cómo probarlo.
- Tocar Probar y llegar al panel propio.

## Verificación

```bash
curl -s "$APP_URL/" | grep -c -E "no oficial de Belo|Pruébalo tú|próximamente|30x_belo_llavero|real y qué es simulado"   # esperado: 5
curl -s "$APP_URL/?lleno=1" | grep -c "Probar"            # esperado: 0 (o solo en textos que no sean el botón; se revisa)
curl -s "$APP_URL/demo/qr" | grep -o "Copiar código" | wc -l   # esperado: 4
pnpm check; echo "exit=$?"
```

## Archivos y contratos

Crear: `src/entrada/config.ts` (`URL_VIDEO = ''`), `src/entrada/textos.ts`, `src/entrada/textos.test.ts`, `src/componentes/entrada/*`. Tocar: `src/app/page.tsx` (reemplaza el marcador de S-101), `src/app/demo/qr/page.tsx` (solo el botón Copiar).

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Una página y un cambio pequeño en otra |
| Ambigüedad | 1 | Diseño con guía, margen local |
| Novedad | 0 | Next y Tailwind ya en uso |
| Riesgo | 1 | Afirmaciones públicas, acotadas por la prueba de palabras prohibidas |
| Verificabilidad | 1 | curl con contenido |
| Razonamiento | 1 | Depende de S-108, S-110a, S-110b y S-120 |
| **Total** | **5** | Tabla: 4 a 7 → `sonnet`. Ningún criterio en 2 |

## Shadow

Nueva por cambio de alcance del usuario; contenido según la adenda del shadow.

## Historial

—
