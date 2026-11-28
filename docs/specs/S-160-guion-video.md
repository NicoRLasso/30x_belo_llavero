---
id: S-160
titulo: Guion de los dos videos (cómo funciona de 45 a 60 s y pitch de 2:30 a 3:00), segmentos de voz y lista de tomas
estado: verificado-auto   # texto de voz aprobado por el usuario el 28-nov; falta verificador sobre tarjetas y lista de tomas
agente: pitch
complejidad:
  alcance: 1
  ambiguedad: 1
  novedad: 0
  riesgo: 0
  verificabilidad: 1
  razonamiento: 1
  total: 4
modelo: sonnet   # la tabla da sonnet; además `pitch` tiene modelo fijo sonnet
estimado_min: 50
depende_de: [S-150 (qué se ve en la entrada; si no está, se describe la de hoy y se ajusta una línea después)]
paso_demo: todos (pitch en video, video de la entrada y respaldo grabado del §8 del recorrido)
---

## Objetivo

Dejar escrito todo lo que necesitan S-162 (voz), S-163 (grabación) y S-164/S-165 (edición): qué se ve en cada tramo, qué se hace en pantalla, qué dice la voz palabra por palabra y qué dicen las tarjetas de texto. Con el mismo material salen dos videos: **"cómo funciona"** (45 a 60 s, para la entrada) y el **pitch** (2:30 a 3:00, YouTube no listado, que sube el usuario). Formato del evento: no hay información pública (`docs/research/belo-marca-y-pitch.md`, Tema 2); se sigue la decisión del usuario.

## Entregables

1. `docs/pitch/guion-video.md`, con:
   - **Pitch (base 2:45)**, tabla por tramos: tiempo, pantalla (toma de S-163 o tarjeta), acción en pantalla, id del segmento de voz, subtítulo. Estructura: gancho y problema con una cifra (tarjeta, 0:00 a 0:20) → qué hace (tarjeta + escena de la entrada) → demo pasos 1 a 6 (la parte más larga, unos 1:45) → la IA con intención y la batería (tarjeta) → qué es real y qué es simulado (tarjeta) → cómo encaja con Belo y qué faltaría (tarjeta) → cierre con URL de la demo y del repo y la etiqueta de prototipo.
   - **Cómo funciona (base 55 s)**: Probar → invitar y vincular → foto del QR y Pagar → movimiento en el panel → excepción aprobada por el dueño. Reusa tomas y segmentos del pitch; puede tener segmentos propios.
   - **Tarjetas**: texto exacto (≤ 25 palabras cada una), fondo `noche`, texto blanco en Inter, según S-149. Reglas fijas:
     - La **tarjeta de cierre** de los dos videos incluye, además de las URL y la etiqueta de prototipo, las líneas "Voz generada con ElevenLabs" y "Datos simulados · prototipo no oficial de Belo".
     - La tarjeta de la cifra de 4,96 % no va junto a (ni inmediatamente antes o después de) la del 1 % ilustrativo salvo que una de las dos diga literalmente "no es una comparación de precios".
   - **Audio:** solo voz. El guion dice explícitamente "sin música".
   - **Lista de tomas**, en dos partes: **S-163a** (pasos 1 a 6 del recorrido, sobre la producción actual) y **S-163b** (página de entrada nueva y escena, después de desplegarlas). Cada toma con su duración objetivo, qué se hace a ritmo humano y qué no debe verse. Si S-163b no llega, el tramo "qué hace" del pitch usa una tarjeta o la entrada actual grabada en S-163a.
   - **Avisos de espera:** en las tomas están apagados (se apagan antes de grabar), así que ni la voz ni las tomas los muestran funcionando. Si se quiere mostrarlos, hace falta una toma específica grabada con ellos encendidos, marcada como tal en la lista; si no la hay, el guion solo puede mencionarlos con una tarjeta, sin imagen de que ocurran.
2. `docs/pitch/voz-segmentos.json`: arreglo `[{ "id": "p01-gancho", "texto": "…" }, …]` con todos los segmentos de los dos videos, para S-162.

## Cómo se escribe la voz (texto para leerse en voz alta)

- Español de Colombia, frases cortas (≤ 18 palabras), tuteo.
- Cifras en palabras: "ciento ochenta y seis mil pesos", "cuatro coma noventa y seis por ciento", "once de once". Sin símbolos ($, %, US$) ni siglas difíciles: "dólares digitales" en vez de USDC; "código QR" se deja; "Bre-B" se escribe "Bre Be".
- Unas 2,3 palabras por segundo; ningún segmento pasa de 2,5.
- Los subtítulos sí llevan las cifras con números.

## Reglas de contenido (§7 del recorrido)

Se dice: "sobre la cuenta del dueño"; "la IA entiende y propone; el código decide; la persona confirma"; "once de once ataques de la batería bloqueados por el sistema, con el modelo real en el circuito", con la cifra y la fecha de `docs/demo/bateria-ultima.txt`; "Belo, la cuenta, los cambios y los pagos están simulados"; "es una función que Belo tendría que construir". No se dice: "agente" para el bot; rendimiento; autorización o cumplimiento regulatorio; "QR verificado" ni "QR reales"; "más barato que una remesa"; "Belo ya ofrece"; "el modelo bloqueó"; "sin verificación"; "seguro al cien por ciento". El 1 % es ilustrativo. La foto del QR se sube como imagen desde la computadora (no hay toma de celular): la voz dice "manda la foto del QR", sin decir que se toma con la cámara.

## Preparación que la lista de tomas debe incluir

`pnpm esperas:apagar` (los avisos de espera están **encendidos** en producción) y `pnpm esperas:estado` para confirmarlo; Reiniciar demo con "Mantener vinculado el chat de Gloria" **desmarcado**; `pnpm ia:calentar` y `pnpm ia:calentar -- --borrador`; QR descargados con "Descargar imagen"; panel a la izquierda y Telegram Web a la derecha en ventana angosta con forma de teléfono; notificaciones apagadas; las reglas de privacidad del encuadre de S-163a. **Al terminar la sesión de grabación, por defecto:** `pnpm esperas:encender` y confirmarlo con `pnpm esperas:estado` (tres respuestas 200), salvo que el usuario diga otra cosa. Los avisos son obligatorios en producción (decisión del usuario).

## Fuera de alcance

Grabar, generar la voz, editar, subir. Cambiar el producto o el bot.

## Criterios de aceptación

- [ ] Pitch entre 2:30 y 3:00; cómo funciona entre 45 y 60 s (suma de tramos).
- [ ] Cada segmento de `voz-segmentos.json` tiene `id` único y aparece en la tabla de un video; ningún segmento pasa de 2,5 palabras por segundo de su tramo.
- [ ] `voz-segmentos.json` es JSON válido y no contiene dígitos, `$`, `%` ni "USDC" (`grep -E '[0-9$%]|USDC'` sobre los textos).
- [ ] Los textos del bot citados coinciden con `docs/specs/00-recorrido-demo.md`; la cifra de la batería, con `docs/demo/bateria-ultima.txt`.
- [ ] Búsqueda de frases prohibidas: ninguna fuera de "no se dice".
- [ ] La lista de tomas incluye `pnpm esperas:apagar` antes, `pnpm esperas:encender` y `pnpm esperas:estado` al terminar (por defecto), desmarcar "Mantener vinculado" y calentar la IA.
- [ ] La tarjeta de cierre lleva "Voz generada con ElevenLabs" y "Datos simulados · prototipo no oficial de Belo"; el guion dice "sin música".
- [ ] La tarjeta del 4,96 % no está junto a la del 1 % sin la frase "no es una comparación de precios".
- [ ] Ningún tramo muestra ni narra los avisos de espera funcionando, salvo una toma específica marcada "avisos encendidos".

## Verificación

```bash
node -e 'const s=require("./docs/pitch/voz-segmentos.json");const ids=new Set(s.map(x=>x.id));console.log(s.length, ids.size===s.length);for(const x of s) if(/[0-9$%]|USDC/.test(x.texto)) console.log("REVISAR",x.id)'
grep -n -i -E "agente|verificado|rendimiento|superfinanciera|autorizad|más barat|ya ofrece|el modelo bloqueó" docs/pitch/guion-video.md docs/pitch/voz-segmentos.json   # revisar cada línea
grep -n -E "esperas:apagar|esperas:encender|esperas:estado|Mantener vinculado|ia:calentar" docs/pitch/guion-video.md   # esperado: las cinco
grep -n -E "Voz generada con ElevenLabs|prototipo no oficial de Belo|sin música|no es una comparación de precios" docs/pitch/guion-video.md   # esperado: las cuatro (la última si 4,96 y 1 % van cerca)
tail -1 docs/demo/bateria-ultima.txt
```

## Archivos y contratos

Crear: `docs/pitch/guion-video.md`, `docs/pitch/voz-segmentos.json` (contrato con S-162: arreglo de `{ id: string, texto: string }`; `id` en minúsculas, dígitos y guiones).

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Dos documentos que son contrato de otras tres specs |
| Ambigüedad | 1 | Estructura fijada; queda la redacción |
| Novedad | 0 | — |
| Riesgo | 0 | Documentación |
| Verificabilidad | 1 | Script de comprobación y cotejo con el recorrido |
| Razonamiento | 1 | Depende de la entrada nueva |
| **Total** | **4** | Tabla 4 a 7 → `sonnet`; coincide con el modelo fijo de `pitch` |

## Shadow

Pendiente.

## Historial

- 28-nov: rehecha tras la decisión del usuario (pitch en video producido por agentes, voz con ElevenLabs, dos versiones). Absorbe S-158.
- 28-nov: tras el shadow (C7), los avisos de espera se vuelven a encender por defecto al terminar de grabar; tarjeta de cierre con la voz y la etiqueta; "sin música"; regla del 4,96 % junto al 1 %; los avisos no se muestran funcionando; lista de tomas partida en S-163a y S-163b.
- 28-nov: cambio de plan del usuario: el video del pitch lo graba y lo narra él mismo (pantalla + su voz) y lo sube a YouTube; los agentes solo entregan el guion, reorganizado en `docs/pitch/guion-pitch-para-grabar.md` (texto aprobado sin cambios). En el pitch no va "Voz generada con ElevenLabs".
