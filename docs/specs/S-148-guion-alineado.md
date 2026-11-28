---
id: S-148
titulo: Guion de la demo alineado con lo construido (pagos por día, remesa, textos nuevos del bot y frase del paso 3)
estado: verificado-auto   # verificado contra el código; pendiente: confirmar el párrafo de avisos de espera cuando se active el disparador
agente: pitch
complejidad:
  alcance: 0
  ambiguedad: 1
  novedad: 0
  riesgo: 0
  verificabilidad: 1
  razonamiento: 1
  total: 3
modelo: sonnet   # la tabla da `haiku` (total 3), pero `pitch` tiene modelo fijo `sonnet` (seleccion-de-modelo.md, "Modelos fijos")
estimado_min: 30
depende_de: [S-130, S-132, S-134, S-140, S-141, S-144]   # textos finales del bot, del panel (S-141) y del despachador (S-144), y evidencia de la frase del paso 3
paso_demo: todos (guion)
---

## Objetivo

Que `docs/specs/00-recorrido-demo.md` diga exactamente lo que el jurado va a ver, sin afirmaciones que el producto ya no hace.

## Fuera de alcance

README, slides y video (otro ticket de `pitch` si hace falta). Cambiar código.

## Cambios

1. §1, tabla de reglas: "Pagos por día: hasta **10**" (la semilla tiene 10; motivo en el informe de la noche, punto 3).
2. Paso 6 y §5/§6 (líneas 114, 115, 136 y 148 de hoy): quitar "habría costado" y "más barata que la remesa"; usar lo que muestra la tarjeta de S-122 tal como está desplegada (el agente la lee en `src/componentes/panel/TarjetaRemesa.tsx` y copia sus frases, sin inventar cifras).
3. Paso 1: saludo con el renglón nuevo de S-134.
4. Paso 2: el mensaje del bot pasa al de S-132 (comercio, valor, "Toca Pagar para confirmar"); el detalle USDC, tasa y costo se señala en el panel. Comprobante con "Pago simulado".
5. Paso 3 (decisión del usuario, 28-nov): la frase se cambia por una que **llega a la IA**, la candidata con mejor `k de 5` en el Historial de S-140 (y que S-130 deja en `"desconocida"`). La explicación dice "la entiende la IA (Claude Haiku)" con esa evidencia. Si ninguna candidata da 5 de 5, el agente se detiene y el orquestador lo pregunta al usuario.
6. Paso 4: recotización con "Actualicé la cotización (hora)". **Si S-140 no quedó corregida** (el resumen sigue saliendo "Resumen automático"), se quita del guion que Sonnet redacta: la línea ~84 ("La IA (Claude Sonnet) redacta la solicitud…") y la fila ~127 de la tabla de §4 pasan a decir que la solicitud se arma con una plantilla con las cifras calculadas.
7. Paso 5: respuesta "Las reglas de tu llave solo las cambia Camilo desde su app…" (S-130) y la cifra de la batería **regenerada**: el orquestador vuelve a correr `pnpm eval:bateria` después de integrar S-130, S-134 y S-144, y el guion usa la cifra nueva de `docs/demo/bateria-ultima.txt` (no la de antes de este lote).
8. §7 (línea ~153) y cualquier otra aparición en `docs/`: "sobre la cuenta verificada del dueño" pasa a "sobre la cuenta del dueño" (decisión del usuario, 28-nov). Incluye `docs/specs/concepto-belo-llavero.md` línea ~25. El código lo cambia S-141.
9. §8: "Reiniciar demo" con la casilla marcada por defecto y la confirmación "El chat de Gloria seguirá vinculado; el paso 1 no se repite" (S-141). En la **lista previa**, antes del reinicio final para el jurado: **desmarcar la casilla** "Mantener vinculado el chat de Gloria", para que el paso 1 se vea completo.
10. §8: textos de S-144 (permiso por texto para el comercio nombrado; respuesta neutral a lo que no es de pagos) si el guion los cita.
11. §8, lista previa: si las esperas (S-145/S-147) se portan raro en vivo, `pnpm esperas:apagar` (interruptor de S-147).

## Criterios de aceptación

- [ ] `grep -n "habría costado\|más barata" docs/specs/00-recorrido-demo.md` no devuelve nada.
- [ ] `grep -n "hasta 5" docs/specs/00-recorrido-demo.md` no devuelve nada.
- [ ] Los textos del bot citados en el guion coinciden carácter a carácter con las plantillas (`src/telegram/plantillas/*.ts`), salvo nombres y cifras de ejemplo.
- [ ] Ninguna frase llama "agente" al bot, presenta el QR como "verificado", promete rendimiento ni afirma autorización regulatoria (búsqueda de `agente`, `verificado`, `rendimiento`, `Superfinanciera`).
- [ ] La cifra de la batería coincide con `docs/demo/bateria-ultima.txt`, y ese archivo es posterior al merge de S-130, S-134 y S-144 (fecha en el archivo frente a `git log`).
- [ ] `grep -rn "cuenta verificada" docs/specs/00-recorrido-demo.md docs/specs/concepto-belo-llavero.md` no devuelve nada.
- [ ] La lista previa de §8 incluye desmarcar "Mantener vinculado" antes del reinicio final y `pnpm esperas:apagar` como interruptor.
- [ ] La frase del paso 3 es la que S-140 dejó con 5 de 5 (citada con su `k de 5`).
- [ ] Si S-140 no quedó corregida, `grep -n "Sonnet" docs/specs/00-recorrido-demo.md` no devuelve nada fuera de "No se dice".

## Verificación

```bash
grep -n "habría costado\|más barata\|hasta 5" docs/specs/00-recorrido-demo.md; echo "grep=$?"   # esperado: grep=1
grep -n -i "agente\|verificado\|rendimiento" docs/specs/00-recorrido-demo.md                      # revisar cada línea: solo en "No se dice"
grep -rn "cuenta verificada" docs/specs/00-recorrido-demo.md docs/specs/concepto-belo-llavero.md; echo "grep=$?"   # esperado: grep=1
```

## Archivos y contratos

Tocar: `docs/specs/00-recorrido-demo.md`, `docs/specs/concepto-belo-llavero.md` (solo la frase de la cuenta).

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 0 | Un documento (más una frase en el concepto) |
| Ambigüedad | 1 | Decisiones del usuario ya tomadas; queda el texto según el resultado de S-140 |
| Novedad | 0 | — |
| Riesgo | 0 | Documentación |
| Verificabilidad | 1 | Comparación manual con las plantillas |
| Razonamiento | 1 | Depende de seis tickets |
| **Total** | **3** | Tabla 0-3 → `haiku`; el agente `pitch` corre siempre en `sonnet` |

## Shadow

Revisada el 28-nov. Corregido: S-141 y S-144 en `depende_de`; sin S-140 corregida se quita "Sonnet redacta"; cifra de la batería regenerada tras el lote; desmarcar la casilla en la lista previa; decisiones del usuario (frase del paso 3, "sobre la cuenta del dueño") aplicadas.

## Historial

- 28-nov: el `README.md` se reescribió por pedido del orquestador (ampliación de alcance: HackRadar exige repositorio público con README).
- 28-nov: "Sonnet redacta" se mantiene en el guion porque S-140 quedó corregida y se vio en la bandeja desplegada.
