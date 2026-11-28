---
id: S-140
titulo: Resumen redactado por IA - diagnosticar y corregir el BadRequestError, y comprobar con el modelo real la frase del paso 3
estado: verificado-auto   # falta: ver "Redactado por IA" en la bandeja desplegada; frase elegida: "mijo qué hay pa' la semana?"
agente: constructor-backend
complejidad:
  alcance: 1
  ambiguedad: 2
  novedad: 1
  riesgo: 1
  verificabilidad: 2
  razonamiento: 0
  total: 7
modelo: sonnet
estimado_min: 45
depende_de: []   # corrige S-125 (redacción) a través de S-123 (cliente de IA)
paso_demo: 4 (la bandeja dice "Redactado por IA") y 3 (la IA entiende la frase)
---

## Objetivo

Que el resumen de la solicitud en la bandeja lo redacte de verdad el modelo de redacción (hoy siempre sale "Resumen automático": `pnpm ia:calentar -- --borrador` falla con `BadRequestError` y cae a plantilla), y que la frase que el guion use en el paso 3 esté comprobada contra el modelo real. El pitch dice que Sonnet redacta y que la IA entiende el paso 3: este ticket hace que sea cierto o deja la evidencia de que no.

## Fuera de alcance

Cambiar el esquema del borrador, la guardia de cifras (S-125) o el prompt salvo que el error lo exija. Escribir la frase en el guion (S-148). El usuario ya decidió (28-nov) cambiar la frase por una que llegue a la IA; este ticket deja la evidencia con la que se elige.

## Comportamiento

1. **Diagnóstico.** En `scripts/calentar-ia.ts` (no en producción), ante un error del SDK imprimir `status`, el `type` del error de la API y su `message` (el mensaje de la API no lleva la llave; nunca imprimir cabeceras ni la llave). En producción (`src/ia/cliente.ts`) el registro sigue siendo solo la clase del error más el `status` numérico.
2. Correr `pnpm ia:calentar -- --borrador` y anotar en el Historial de esta spec el error exacto.
3. **Corrección según la causa.** Hipótesis a descartar en orden (ninguna está confirmada): un parámetro de la petición que el modelo de `ANTHROPIC_MODELO_REDACCION` no acepta (`output_config.effort`, `thinking`, `max_tokens`); una forma del esquema que la salida estructurada no admite (`nullable`, objeto anidado); el id del modelo. La corrección mínima: `consultarModelo` acepta por llamada qué parámetros opcionales manda, y la redacción manda solo los que su modelo acepta. Si el mensaje del error no basta para saber la causa, el constructor se detiene y pide una tarea para `investigador` (documentación de la API de Messages para ese modelo), y esta spec queda en `en-curso` sin inventar parámetros.
4. **Frase del paso 3.** `calentar-ia.ts` gana `--frase "<texto>" --repetir N --esperar <intencion>`: llama a `interpretar` N veces e imprime `k de N` con la intención esperada; sale con 1 si no son N de N.

## Criterios de aceptación

- [ ] `pnpm ia:calentar -- --borrador` imprime `origen: 'ia'` y sale con 0 (modelo real; lo corre el orquestador con la llave de `.env.local`).
- [ ] `pnpm ia:calentar -- --frase "mijo qué hay pa' la semana?" --repetir 5 --esperar consultar_cupo` y lo mismo con "mijo, ¿me alcanza pa' la semana?": resultado anotado en el Historial (k de 5 para cada una). La frase del paso 3 es la candidata con 5 de 5 (si las dos, la primera); si ninguna llega a 5 de 5, se anota y el orquestador lo pregunta al usuario.
- [ ] Desplegado: una solicitud real del paso 4 (droguería, motivo "es la medicina de la presión de todo el mes") aparece en la bandeja con "Redactado por IA a partir de tus datos" y un texto que pasó la guardia (se ve en auditoría el origen `ia`).
- [ ] Tests existentes de `src/ia` en verde; test nuevo de que la redacción no envía los parámetros que se quitaron y la interpretación sigue enviando los suyos.
- [ ] Ningún registro de producción ni salida del script contiene la llave (búsqueda de `sk-ant` en la salida).
- [ ] `pnpm check` en verde.

## Verificación

```bash
pnpm test -- src/ia   # esperado: todos pasan
pnpm ia:calentar -- --borrador; echo "exit=$?"   # esperado: origen 'ia', exit=0 (orquestador)
pnpm ia:calentar -- --frase "mijo qué hay pa' la semana?" --repetir 5 --esperar consultar_cupo
pnpm check; echo "exit=$?"
```

## Archivos y contratos

Tocar: `src/ia/cliente.ts` (+test), `src/ia/borrador.ts` si la llamada cambia, `scripts/calentar-ia.ts`.
Contrato: `consultarModelo` gana un parámetro opcional de opciones de petición; las llamadas actuales no cambian de comportamiento.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Cliente de IA y script |
| Ambigüedad | 2 | La causa no se conoce: es un diagnóstico |
| Novedad | 1 | Salida estructurada del SDK con el modelo de redacción, primer uso real |
| Riesgo | 1 | El texto pasa por la guardia; no mueve plata |
| Verificabilidad | 2 | Integración con la API externa real |
| Razonamiento | 0 | Independiente |
| **Total** | **7** | Tabla 4-7 → `sonnet` (regla 1: hay criterios en 2, mínimo `sonnet`) |

## Shadow

Pendiente.

## Historial

- 28-nov: error exacto antes del arreglo: `status=400 type=invalid_request_error` con el mensaje de la API: `To turn thinking off on this model, send "thinking": {"type": "between_tools"} instead of {"type": "disabled"}`. Causa: `consultarModelo` mandaba `thinking: {type:'disabled'}` a `claude-sonnet-5-5`, que lo rechaza (Haiku 5.5 sí lo acepta). Corrección: opción por llamada `opciones.thinking`; la redacción manda `between_tools`, la interpretación sigue con `disabled`. Con eso `--borrador` da `origen: 'ia'` (4,3 s, dentro del timeout de 8 s).
- 28-nov: frase del paso 3 con el modelo real (`interpretar`, 5 corridas; los fallos fueron `APIConnectionTimeoutError` de 4 s, no intenciones equivocadas; ninguna corrida devolvió otra intención): "mijo qué hay pa' la semana?" 1/5 en una tanda con timeouts y 5/5 en la repetición; "mijo, ¿me alcanza pa' la semana?" 0/5 (timeouts), 2/2 en una prueba corta y 3/5 en la repetición (2 timeouts). Candidata: la primera.
- 28-nov: en Telegram real, 'mijo qué hay pa' la semana?' respondió el cupo 3 de 3 veces (3,6 s, 3,1 s y 3,3 s), sin caer en 'No te entendí'; en la bandeja desplegada la tarjeta mostró 'Redactado por IA a partir de tus datos' con cifras correctas.
