---
id: S-150
titulo: Página de entrada nueva - jerarquía, textos de intención y hueco reservado para la escena
estado: verificado-auto   # verificada en navegador local con la ilustración; sin video por decisión del usuario; falta probar Probar en producción tras desplegar
agente: constructor-web
complejidad:
  alcance: 1
  ambiguedad: 2
  novedad: 0
  riesgo: 1
  verificabilidad: 2
  razonamiento: 1
  total: 7
modelo: sonnet
estimado_min: 55
depende_de: [S-149]
paso_demo: entrada (lo primero que ve el jurado en la URL de la demo, §9 del recorrido)
---

## Objetivo

Que `/` se vea terminada y se entienda en 10 segundos: qué hace Belo Llavero y con qué intención, cómo probarlo y qué es real. Rehace la presentación de S-128 sin perder nada funcional. La escena animada entra después (S-151 y S-152) en un hueco que esta spec deja reservado, así la página puede integrarse aunque la escena se retrase.

## Antes de diseñar

El constructor carga y sigue la skill `ui-ux-pro-max:ui-ux-pro-max` (y `ui-ux-pro-max:design-system` si la necesita para aplicar los tokens de S-149). Si no puede cargarla, se detiene y lo reporta. Usa solo los tokens de S-149; no define colores nuevos.

Estilo (de `docs/research/belo-marca-y-pitch.md`, "Estilo en 5 líneas"): **tema oscuro** (`noche` de fondo, tarjetas `carbon` con radio 20 px, casi sin sombras, mucho espacio), titulares grandes en Inter 700 blanco, cuerpo `texto-suave`, el botón **Probar** como botón primario en píldora blanca con texto negro, violeta para tarjetas destacadas (por ejemplo "Pruébalo tú") y menta solo como acento escaso (foco, visto bueno). Sin logo, sin la "sonrisa" menta del logo, sin fotos.

## Fuera de alcance

- La ilustración y su animación (S-151, S-152). Aquí solo el hueco.
- El panel y `/demo/qr` (S-153). `BotonProbar.tsx`, `acciones-entrada.ts`, `Video.tsx` y `CopiarCodigo.tsx` no cambian de lógica (se pueden cambiar clases de estilo en `BotonProbar.tsx` y `Video.tsx`).
- Textos del bot. Las variantes `?vencido=1` y `?lleno=1` conservan su comportamiento.
- Logo o nombre gráfico de Belo.

## Estructura (en este orden)

1. **Portada.** Etiqueta literal y visible arriba: "Prototipo de hackathon · datos simulados · no oficial de Belo". Nombre "Belo Llavero" en texto (único `h1`). Titular, bajada, intención y línea de IA (textos abajo). Enlace "Pruébalo tú en tres pasos" a `#pruebalo` (en la variante `lleno`, el enlace va a `#video` con el texto "Ver el recorrido en video"). Al lado (escritorio) o debajo (celular): el hueco de la escena.
2. **Pruébalo tú** (`id="pruebalo"`): los tres pasos actuales, con el botón **Probar** dentro del paso 1 (un solo botón Probar en la página) y el enlace "Ver los QR de muestra". Aviso de `vencido` como hoy.
3. **Video** (`id="video"`): el componente `Video` actual (recuadro "Video del recorrido: próximamente" mientras no haya video).
4. **Qué es real y qué es simulado**: los mismos ítems de `TEXTOS.real` y `TEXTOS.simulado`, sin cambiar ni uno.
5. **Pie**: "Proyecto hecho para un hackathon. No es un producto de Belo ni está respaldado por Belo." y el enlace al repositorio.

## Textos (en `src/entrada/textos.ts`; tomados de la descripción vigente de `docs/entrega/hackradar.md`, que el usuario aprobó)

- `frase` (titular): "Comparte la plata con alguien de confianza sin entregarle la cuenta ni la tarjeta."
- `paraQuien` (bajada): "El dueño da una llave con cupo y reglas. Quien la recibe paga desde un chat de Telegram, con la foto de un QR y un botón, sobre la cuenta del dueño, aunque no tenga cuenta bancaria propia. Lo que se sale de las reglas vuelve al dueño para que decida."
- `intencion` (nuevo): "Que mandar plata a la familia deje de ser solo un giro: autonomía para quien la recibe y control para quien la envía."
- `ia` (nuevo): "La inteligencia artificial ayuda a entender los mensajes, pero nunca paga ni decide."
- `metaDescripcion`: "Prototipo de hackathon con datos simulados, no oficial de Belo: comparte la plata con alguien de confianza sin entregarle la cuenta ni la tarjeta."
- `enlacePruebalo` (nuevo): "Pruébalo tú en tres pasos". `enlaceVideo` (nuevo): "Ver el recorrido en video".
- `escenaAlt` (nuevo, lo usa el hueco y luego S-151): "Ilustración: en otro país, de noche, una persona le da una llave desde su celular. La llave viaja por una línea de plata hasta una tienda de barrio en Colombia, donde una señora paga el mercado al tendero con su celular frente a un código QR. Aparece un visto bueno."
- `escenaAfuera` (nuevo): "Desde otro país". `escenaTienda` (nuevo): "En una tienda de barrio, en Colombia".
- Todo lo demás de `TEXTOS` queda igual (pasos, real, simulado, pie, QR).

El titular no lleva ejemplos ni personajes (ni "mamá", ni Camilo, ni Gloria). Los pasos sí los nombran, como hoy.

## Hueco de la escena

`src/componentes/entrada/escena/Escena.tsx` (componente de servidor, sin `'use client'`): un `<figure>` con relación de aspecto fija (la que vaya a usar el `viewBox` de S-151; 16:10 por defecto), fondo con los tokens, los dos rótulos `escenaAfuera` y `escenaTienda`, y `escenaAlt` como texto alternativo (`role="img"` + `aria-label`, o `figcaption` visible solo para lectores de pantalla). Es también el **respaldo** si S-151 no llega: debe verse intencional (dos paneles con su rótulo y una línea entre ellos), no como un hueco vacío.

## Criterios de aceptación

Contenido y funcionalidad
- [ ] `curl $APP_URL/` contiene literalmente: la etiqueta de prototipo, el pie "No es un producto de Belo", "sobre la cuenta del dueño", "Pruébalo tú", "Qué es real y qué es simulado", "Video del recorrido: próximamente" (mientras `URL_VIDEO` esté vacío), el enlace a `30x_belo_llavero` y `href="/demo/qr"`.
- [ ] Un solo `h1`. Un solo botón Probar en `normal` y `vencido`; ninguno en `lleno` (tests actuales de `textos.test.ts` siguen pasando).
- [ ] `TEXTOS.real` y `TEXTOS.simulado` son idénticos a los de hoy (test que los compara con la lista literal).
- [ ] Test: `TEXTOS.frase` no coincide con `/mam[aá]|camilo|gloria/i`.
- [ ] Test de palabras prohibidas (`buscarPalabrasProhibidas`) y la lista `NO_DEBEN_APARECER` sobre el texto visible de las tres variantes: ninguna. Tampoco "QR verificado", "más barato" ni "Belo ofrece".
- [ ] Ningún `dangerouslySetInnerHTML` en `src/app/page.tsx` ni en `src/componentes/entrada/`.
- [ ] Sin imágenes de terceros, sin URLs externas nuevas (salvo GitHub, ya existente) y sin dependencias nuevas.

Calidad (medida con `pnpm build && pnpm start` en local; el mismo chequeo en producción lo repite S-154)
- [ ] Lighthouse móvil sobre `/`: Accesibilidad ≥ 95; CLS ≤ 0,05; auditoría `errors-in-console` aprobada; LCP no peor que la línea base de S-154 (paso 0) más 10 %.
- [ ] Sin desplazamiento horizontal a 360 px (`document.documentElement.scrollWidth <= 360`).
- [ ] Contraste AA en todo el texto (la auditoría `color-contrast` de Lighthouse aprobada).
- [ ] Teclado: con Tab se llega en orden a "Pruébalo tú en tres pasos", Probar, "Ver los QR de muestra", el video (si hay iframe) y el repositorio, y todos muestran foco visible.
- [ ] `pnpm check` y `pnpm build` en verde.
- [ ] En producción, dentro de los 10 minutos del merge: versión correcta y Probar lleva a `/panel`; si no, revertido (ver abajo).

## Verificación

```bash
pnpm check; echo "exit=$?"; pnpm build; echo "exit=$?"
pnpm start &   # puerto 3000
curl -s localhost:3000/ | grep -o -E "no oficial de Belo|No es un producto de Belo|sobre la cuenta del dueño|Pruébalo tú|real y qué es simulado|próximamente|30x_belo_llavero|/demo/qr" | sort -u | wc -l   # esperado: 8
curl -s "localhost:3000/?lleno=1" | grep -c ">Probar<"            # esperado: 0
grep -rn "dangerouslySetInnerHTML" src/app/page.tsx src/componentes/entrada/; echo "grep=$?"   # esperado: grep=1
npx --yes lighthouse http://localhost:3000/ --only-categories=performance,accessibility --output=json --output-path="$TMPDIR/lh-s150.json" --chrome-flags="--headless=new" --quiet
node -e 'const r=require(process.argv[1]);const a=r.audits;console.log({acc:r.categories.accessibility.score,cls:a["cumulative-layout-shift"].numericValue,lcp:a["largest-contentful-paint"].numericValue,consola:a["errors-in-console"].score,contraste:a["color-contrast"].score})' "$TMPDIR/lh-s150.json"
```

### Prueba rápida en producción y respaldo (orquestador)

Dentro de los **10 minutos** siguientes al merge en `main`:

```bash
curl -s https://30x-belo-llavero.vercel.app/api/salud/version        # esperado: el sha del merge
curl -s https://30x-belo-llavero.vercel.app/ | grep -c "no oficial de Belo"   # esperado: >= 1
```

y en un navegador: tocar **Probar** lleva a `/panel` con un espacio nuevo. Si algo falla, **sin esperar a nadie**: `git revert <sha del merge>` y `git push`, y se reporta. La producción anterior vuelve en el siguiente despliegue.

360 px, teclado y foco: script de Playwright en una carpeta temporal fuera del repo (`npx --yes playwright install chromium` y un script de Node), sin añadir dependencias al repo. Capturas a 360×800 y 1280×800 de las tres variantes, adjuntas al veredicto.

## Archivos y contratos

Tocar: `src/componentes/entrada/Entrada.tsx`, `src/entrada/textos.ts`, `src/entrada/textos.test.ts`, y solo clases en `BotonProbar.tsx` y `Video.tsx`. Crear: `src/componentes/entrada/escena/Escena.tsx`. No tocar: `src/app/acciones-entrada.ts`, `src/entrada/config.ts`, `src/app/demo/qr/page.tsx`, `src/app/globals.css`.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Un módulo (entrada), cuatro o cinco archivos |
| Ambigüedad | 2 | El diseño visual es abierto (pedido: "se ve horrible"), aunque estructura y textos están fijados |
| Novedad | 0 | Next, Tailwind y los tokens ya en uso |
| Riesgo | 1 | Afirmaciones públicas y el botón que crea el espacio, protegidos por tests |
| Verificabilidad | 2 | Juicio cualitativo del diseño, además de Lighthouse y curl |
| Razonamiento | 1 | Depende de S-149 |
| **Total** | **7** | Tabla 4 a 7 → `sonnet`. Regla 1: criterios en 2 → mínimo `sonnet` (se cumple) |

## Shadow

Pendiente.

## Historial

- 28-nov: tras el shadow, prueba en producción a 10 minutos del merge y respaldo escrito con `git revert`. Textos aprobados por el usuario (`decisiones.md`).
- 28-nov: cambio de dirección del usuario: tema claro con aire (banner lavanda, tarjetas blancas, Probar en la portada, sin video); tokens claros en globals.css y pares de contraste en contraste.test.ts.
