---
id: S-163a
titulo: Grabación de las tomas de los pasos 1 a 6 sobre la producción actual (zona útil de la pantalla, panel y Telegram Web conducidos por un agente)
estado: aprobada   # vuelve a estar vigente (28-nov): los agentes graban la demo técnica; el usuario se graba aparte y se monta encima
agente: orquestador con un agente Opus de navegador (como las pruebas en Telegram real, decisión del 28-nov)
complejidad:
  alcance: 0
  ambiguedad: 1
  novedad: 1
  riesgo: 2
  verificabilidad: 2
  razonamiento: 2
  total: 8
modelo: opus
estimado_min: 90   # tanda 1: preparación y toma de prueba, 30; tanda 2: grabación, 60 (ver regla 4 en la cuenta)
depende_de: [S-160 aprobada (lista de tomas de S-163a), señal del usuario con la hora, pasos del usuario (abajo), S-153 solo si ya está desplegada antes de empezar]
paso_demo: pasos 1 a 6 del recorrido, grabados (insumo del pitch, S-165, y de "cómo funciona", S-164)
---

## Objetivo

Grabar, sin el usuario frente al teclado, una toma limpia de cada paso del recorrido (1 a 6) en la **producción actual**, a ritmo humano, para que S-165 (pitch) y S-164 ("cómo funciona") armen los videos. No depende de la página de entrada nueva ni de la escena (eso es S-163b). Método autorizado por el usuario: `screencapture -v` desde la terminal mientras un agente conduce Chrome.

No hay hora fija: todo queda listo y se espera la **señal del usuario**.

## Pasos del usuario (antes de empezar)

1. Conceder a la terminal el permiso de grabación de pantalla de macOS.
2. Telegram Web con su sesión iniciada en el perfil de Chrome que se use (el agente no inicia sesión ni ve códigos de acceso). Si el perfil dedicado (abajo) exige iniciar sesión de nuevo en Telegram Web, **ese inicio de sesión es paso del usuario**.
3. Activar "No molestar" en el Mac y cerrar las apps con datos personales visibles.
4. No usar el Mac mientras se graba.
5. Responder la pregunta del historial del chat con el bot (abajo).

**Pregunta al usuario (antes de la sesión):** vaciar el historial del chat con el bot en Telegram Web. Opciones: (a, recomendada) lo vacía el usuario; (b) lo vacía el agente con su permiso explícito; (c) no se vacía (las tomas empiezan con mensajes anteriores visibles, peor para el video).

## Privacidad del encuadre (obligatorio)

- **Solo la zona útil:** `screencapture -v -R x,y,w,h` con una región de relación **16:10** que encierre el panel y Telegram Web. Fuera de la región: la barra de menús, el Dock y la barra superior de Chrome (pestañas, dirección, avatar del perfil). Las coordenadas se anotan en el informe.
- **Ventana o perfil de Chrome dedicado** con solo dos ventanas: el panel y Telegram Web. Si crear el perfil dedicado obliga a pedir credenciales al usuario, se usa una ventana nueva del perfil actual sin otras pestañas y se declara en el informe.
- **QR:** se envían pegando la imagen en el chat (copiar y pegar) o desde una **carpeta vacía dedicada** (`.media/qr/`, con solo los cuatro PNG). Nunca se abre el selector de archivos en Descargas ni en otra carpeta con archivos personales.
- **Telegram Web:** el chat del bot queda abierto todo el tiempo. **Prohibido el botón atrás** en la vista angosta (muestra la lista de chats con otros contactos). Si el ancho lo permite, la columna de chats queda fuera de la región grabada.
- **Toma de prueba de 10 s** con la región definitiva, revisada por el orquestador **antes** de la sesión: no sale ningún borde ni indicador de "Chrome está siendo controlado por software de prueba automatizado", ni la barra de menús, ni el avatar, ni otros chats. Si sale, se corrige la región o la ventana y se repite la prueba.
- **Durante la grabación, ningún otro agente abre navegadores visibles** (el orquestador no lanza verificadores con Playwright con interfaz mientras dure la sesión).

## Preparación (agente, en este orden; la lista exacta está en S-160)

1. `.gitignore`: añadir `.media/` si no está (S-162 también lo hace; no se duplica). `git check-ignore .media/tomas/x.mov` devuelve la ruta.
2. `pnpm esperas:apagar` y `pnpm esperas:estado` (los avisos están encendidos en producción; se apagan solo durante la sesión).
3. `pnpm ia:calentar` y `pnpm ia:calentar -- --borrador`.
4. En `/demo/qr`, "Descargar imagen" de los cuatro QR y moverlos a `.media/qr/` (carpeta vacía dedicada).
5. Probar en la entrada para un espacio nuevo; Reiniciar demo con "Mantener vinculado el chat de Gloria" **desmarcado**.
6. Ventanas: panel a la izquierda; Telegram Web a la derecha, angosta, con forma de teléfono, en el chat del bot. Sin barra de favoritos, sin otras pestañas, zoom que deje leer el texto a 1080p.
7. Toma de prueba de 10 s y su revisión (arriba).

## Grabación

- Una toma por paso (S-160, lista de S-163a), en `.media/tomas/<paso>.mov` (ignorado por git). El agente comprueba en `man screencapture` cómo iniciar y detener la grabación de video (opciones `-v`, `-V` y `-R`) antes de la toma de prueba.
- Ritmo humano: pausas de 1 a 2 s antes de cada clic, escritura a velocidad de persona, sin mover el ratón de golpe.
- Si el enlace de invitación no abre el bot en Telegram Web, se escribe en el chat del bot `/start <código del enlace>`, que es lo mismo que recibe el bot con el enlace.
- Si algo sale mal en una toma (error, demora de la IA mayor a 8 s, notificación, algo fuera de lo permitido en el encuadre), se repite esa toma; como mucho tres intentos por toma.
- Un solo espacio para todo; se respetan las pausas de 60 s entre reinicios.

## Al terminar la sesión (por defecto)

`pnpm esperas:encender` y `pnpm esperas:estado`, que debe mostrar **tres respuestas 200**. Solo se dejan apagados si el usuario lo dice expresamente.

## Después de que el usuario apruebe las tomas

Las tomas crudas no se publican nunca (ningún `.mov` va al repo, a YouTube ni a otro lado). Cuando el usuario apruebe los videos finales (S-164 y S-165), se borra `.media/tomas/` y `.media/qr/`.

## Fuera de alcance

La entrada nueva y la escena (S-163b). Editar (S-164, S-165), generar voz (S-162), subir videos, cambiar el producto, el bot o variables de Vercel.

## Criterios de aceptación

- [ ] Toma de prueba de 10 s revisada y aprobada por el orquestador antes de grabar, con las coordenadas de `-R` anotadas.
- [ ] Una toma por paso del recorrido (1 a 6) en `.media/tomas/`, relación 16:10, legible a 1080p (`ffprobe` muestra la resolución y la duración).
- [ ] En ninguna toma aparece: barra de menús, Dock, barra de Chrome o avatar, indicador de "controlado por software", la terminal, `.env.local`, la lista de chats u otros contactos de Telegram, el selector de archivos, notificaciones, correos, el número de teléfono del usuario, pestañas ajenas. El `revisor-seguridad` lo comprueba con un fotograma cada 2 s (`ffmpeg -vf fps=0.5`) y es obligatorio (regla 2).
- [ ] Los textos del bot que se ven coinciden con el recorrido (paso 2: comercio, valor, "Toca Pagar para confirmar"; paso 4: bandeja y aprobación; paso 5: "Tu llave no permite pagos en Licores").
- [ ] Al final, `pnpm esperas:estado` muestra los avisos **encendidos** (tres respuestas 200), salvo indicación expresa del usuario.
- [ ] `.media/` ignorado por git; ningún `.mov` versionado.
- [ ] Informe con la región, la duración de cada toma y los intentos repetidos.

## Verificación

```bash
git check-ignore .media/tomas/paso-1.mov     # esperado: la ruta
git ls-files | grep -E '\.mov$'; echo "mov=$?"   # esperado: mov=1
for f in .media/tomas/*.mov; do ffprobe -v error -select_streams v:0 -show_entries stream=width,height -show_entries format=duration -of csv=p=0 "$f"; done   # esperado: ancho/alto = 1,6
mkdir -p "$TMPDIR/fotogramas" && for f in .media/tomas/*.mov; do ffmpeg -v error -i "$f" -vf fps=0.5 "$TMPDIR/fotogramas/$(basename "$f" .mov)-%03d.png"; done   # revisión del revisor-seguridad
pnpm esperas:estado                          # esperado: tres respuestas 200 (encendidos)
```

## Archivos y contratos

Tocar: `.gitignore` (una línea, `.media/`, si falta). Crear: `.media/tomas/*.mov`, `.media/qr/*.png` (ignorados). Contrato con S-164: tomas 16:10 a densidad Retina, una por paso, nombre `paso-<n>.mov`.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 0 | Una línea de `.gitignore`; no toca código |
| Ambigüedad | 1 | Tomas fijadas por S-160; queda la ejecución |
| Novedad | 1 | Primera grabación de pantalla conducida por agente en este proyecto |
| Riesgo | 2 | Sesión de Telegram del usuario y su pantalla grabada (datos personales) |
| Verificabilidad | 2 | Juicio visual e integración externa (producción, Telegram) |
| Razonamiento | 2 | Flujo de varios pasos con aprobación humana y tiempo real |
| **Total** | **8** | Tabla 8 a 12 → `opus`. Regla 1 → mínimo `sonnet` (se cumple). Regla 2 → `revisor-seguridad` obligatorio. Regla 3 no aplica (novedad 1). **Regla 4:** el estimado realista (90) pasa de 60 → la spec se ejecuta en dos tandas con compuerta entre ellas: **tanda 1** (preparación, encuadre y toma de prueba revisada, 30 min) y **tanda 2** (las seis tomas y el reencendido de los avisos, 60 min). Si el shadow o el usuario prefieren dos ids, la tanda 1 pasa a ser su propia spec sin cambiar el contenido |

## Shadow

Objeción C7 (avisos apagados después de grabar) atendida: se encienden por defecto al terminar. Resto pendiente.

## Historial

- 28-nov: nace de partir S-163 tras el shadow. Graba sobre la producción actual; privacidad del encuadre; sin dependencia de S-162; reencendido de los avisos por defecto.
