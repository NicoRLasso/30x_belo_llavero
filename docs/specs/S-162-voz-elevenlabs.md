---
id: S-162
titulo: Script `pnpm voz:generar` - voz por segmentos con la API de ElevenLabs
estado: verificado-auto   # segunda verificación aprobada; falta la pasada formal del revisor de seguridad
agente: constructor-backend
complejidad:
  alcance: 1
  ambiguedad: 1
  novedad: 1
  riesgo: 2
  verificabilidad: 1
  razonamiento: 1
  total: 7
modelo: sonnet
estimado_min: 45
depende_de: [contrato de docs/pitch/voz-segmentos.json (S-160; para construir basta un archivo de ejemplo), variables ya puestas por el usuario en .env.local]
paso_demo: presentación (voz de los dos videos)
---

## Objetivo

Un comando que lee los segmentos del guion y escribe un MP3 por segmento con la voz elegida por el usuario, sin exponer la clave. Primero genera una frase de prueba para que el usuario apruebe la voz antes de gastar créditos en todo el guion.

## Antes de escribir código

El constructor consulta la **documentación oficial de ElevenLabs** (endpoint de texto a voz, cabecera de autenticación, cuerpo, formato de salida, parámetros de idioma y si el modelo `eleven_v4` existe y acepta `language_code`). No confía en la memoria: el id `eleven_v4` no está verificado. Si no tiene acceso web, se detiene y pide al orquestador una tarea para `investigador`. Anota en el Historial la URL y la fecha de lo que leyó. Si `ELEVENLABS_MODEL_ID` no es válido, el script falla con un mensaje claro (sin cambiar de modelo por su cuenta).

## Fuera de alcance

Escribir el guion (S-160), editar el video (S-164), subir audio a ningún lado, clonar voces, usar el SDK de ElevenLabs (se usa `fetch` de Node: sin dependencias nuevas).

## Comportamiento

- `pnpm voz:generar -- --prueba`: genera `prueba.mp3` con una frase fija ("Hola. Esta es la voz de prueba del recorrido de Belo Llavero.") y termina.
- `pnpm voz:generar`: lee `docs/pitch/voz-segmentos.json` (o la ruta de `--entrada`) y escribe `.media/voz/<id>.mp3`. Salta los que ya existen salvo `--forzar`; `--solo <id>` genera uno. Al final imprime una tabla id, caracteres y duración aproximada (si la API la devuelve; si no, solo caracteres).
- Lee `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID`, `ELEVENLABS_MODEL_ID`, `ELEVENLABS_LANGUAGE_CODE` y `ELEVENLABS_LOCALE` de `.env.local` (mismo patrón `--env-file-if-exists` de los otros scripts). Si falta una, lo dice por su nombre, sin valor.
- **Nunca** imprime la clave, las cabeceras ni el cuerpo de la petición. En error, imprime el código HTTP y el mensaje de error de la respuesta, recortado a 200 caracteres y pasado por un filtro que reemplaza la clave por `***` si apareciera.
- **Cuota antes de la corrida completa** (no en `--prueba` ni `--solo`): suma los caracteres de los segmentos que faltan por generar y consulta la cuota de caracteres restante de la cuenta con el endpoint que confirme la documentación oficial (candidato: `GET /v1/user/subscription`; los nombres de los campos se toman de la documentación, no de memoria, y se anotan en el Historial). Si la cuota restante no alcanza, aborta **antes de la primera petición de voz** con un mensaje claro: "Cuota insuficiente: faltan N caracteres, quedan M." Si la consulta falla, aborta con el código HTTP (sin cabeceras ni clave).
- Pausa corta entre peticiones y un reintento ante 429; nada más.
- `.media/` va a `.gitignore` (si S-163a ya añadió la línea, no se duplica). Solo los **nombres** de las cinco variables van a `.env.example`.

## Criterios de aceptación

- [ ] `pnpm voz:generar -- --prueba` crea `.media/voz/prueba.mp3` que se reproduce (`afplay` o `ffprobe` muestra audio) y el usuario aprueba la voz.
- [ ] Con el archivo de ejemplo de dos segmentos, crea dos MP3; una segunda corrida no vuelve a llamar a la API.
- [ ] Test sin red: con una cuota falsa menor que los caracteres pendientes, el script aborta con "Cuota insuficiente" y no hace ninguna petición de texto a voz.
- [ ] Test unitario (sin red): arma la petición con un `fetch` falso, comprueba ruta, cabeceras y cuerpo según la documentación anotada, y que ningún `console.*` recibe la clave (se espía la salida).
- [ ] `git check-ignore .media/voz/prueba.mp3` confirma que está ignorado; `git grep -n "ELEVENLABS_API_KEY=."` no devuelve nada; `.env.example` tiene los cinco nombres sin valor.
- [ ] Sin dependencias nuevas; `pnpm check` en verde.
- [ ] `revisor-seguridad` revisa después del verificador (regla 2).

## Verificación

```bash
pnpm check; echo "exit=$?"
pnpm voz:generar -- --prueba 2>&1 | tee "$TMPDIR/voz.log"; ffprobe -v error -show_entries format=duration .media/voz/prueba.mp3
node --env-file=.env.local -e 'const l=require("fs").readFileSync(process.argv[1],"utf8");const k=process.env.ELEVENLABS_API_KEY||"";console.log(k.length>0 && !l.includes(k) ? "OK" : "REVISAR")' "$TMPDIR/voz.log"   # esperado: OK (no imprime la clave)
git check-ignore .media/voz/prueba.mp3          # esperado: la ruta
grep -E "^ELEVENLABS_" .env.example             # esperado: 5 líneas sin valor
git diff main -- package.json | grep -E '^\+.*"(dependencies|devDependencies)"'; echo "grep=$?"   # esperado: grep=1
```

## Archivos y contratos

Crear: `scripts/voz-generar.ts`, `src/voz/peticion.ts` (arma la petición; función pura), `src/voz/peticion.test.ts`. Tocar: `package.json` (solo el script `voz:generar`), `.env.example`, `.gitignore`. Contrato de entrada: `docs/pitch/voz-segmentos.json` (S-160).

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Un script, un módulo pequeño y configuración |
| Ambigüedad | 1 | Comportamiento fijado; los detalles de la API se leen en la documentación |
| Novedad | 1 | API conocida, primer uso aquí (el id del modelo está por verificar) |
| Riesgo | 2 | Secreto (clave de API) |
| Verificabilidad | 1 | Test sin red y una escucha |
| Razonamiento | 1 | Depende del contrato de S-160 |
| **Total** | **7** | Tabla 4 a 7 → `sonnet`. Regla 1 (riesgo 2) → mínimo `sonnet`, se cumple. Regla 2 → `revisor-seguridad` obligatorio. Regla 3 no aplica (novedad 1) |

## Pendiente del usuario

Confirmar **ya** que la licencia de su plan de ElevenLabs permite publicar el audio (YouTube y la página). Sin esa confirmación, los videos no se publican.

Si la voz elegida (`ELEVENLABS_VOICE_ID`) es de la biblioteca compartida (Voice Library) y no una voz propia o prediseñada, revisar además las condiciones de uso de esa voz (algunas tienen restricciones de uso comercial o aviso de atribución). El constructor anota en el Historial de qué tipo es la voz si la API lo informa; no lo supone.

## Shadow

Pendiente.

## Historial

- 28-nov: tras el shadow, consulta de cuota antes de la corrida completa (aborta si no alcanza) y nota sobre las condiciones de voces de la biblioteca compartida.
- 28-nov: documentación leída (elevenlabs.io/docs, 28-nov-2026). Texto a voz: `POST https://api.elevenlabs.io/v1/text-to-speech/{voice_id}?output_format=mp3_44100_128` (api-reference/text-to-speech/convert), cabecera `xi-api-key`, cuerpo `text`, `model_id`, `language_code`. Cuota: `GET https://api.elevenlabs.io/v1/user/subscription` (api-reference/user/subscription/get), campos `character_count` y `character_limit` (restante = límite menos conteo). Modelos válidos (overview/models): eleven_v4, eleven_v4_turbo, eleven_v3, eleven_v3_conversational, eleven_multilingual_v2, eleven_flash_v2_5, eleven_flash_v2; `eleven_v4` existe. Tipo de voz no consultado.
- 28-nov: prueba real con `--prueba "Hola. Así funciona Belo Llavero."`: HTTP 200, MP3 de 2,88 s; la consulta de cuota devolvió 200 y quedaban 7.342 caracteres.
- 28-nov: tras el revisor, se añaden topes de texto (2.000 por segmento, 12.000 por archivo), `redirect: "error"` en todas las llamadas y la carpeta de salida se crea después de la consulta de cuota.
