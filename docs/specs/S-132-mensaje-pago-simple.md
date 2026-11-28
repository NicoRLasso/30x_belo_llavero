---
id: S-132
titulo: Mensaje de pago simple, con el valor escrito resaltado y en palabras, y QR ya pagado avisado al leerlo
estado: verificado-auto   # segunda verificación aprobada; la recotización conserva el valor escrito resaltado (decisión del usuario); falta recorrido real de seis pasos
agente: constructor-backend
complejidad:
  alcance: 2
  ambiguedad: 1
  novedad: 0
  riesgo: 2
  verificabilidad: 0
  razonamiento: 1
  total: 6
modelo: sonnet
estimado_min: 50
depende_de: [S-131, S-133]   # S-133 va antes, con el mismo constructor y en orden (el texto nuevo que pide el valor menciona "18 mil"). Cambia textos de S-114 (propuesta), S-115 (recotización y comprobante) y S-124 (aviso de no coincidencia)
paso_demo: 2, 4 y 5 (lo que Gloria ve antes de tocar Pagar)
---

## Objetivo

Que una persona mayor vea solo lo que necesita para decidir: comercio, valor y botones. Si el valor lo escribió ella (QR sin monto), el valor sale resaltado y en palabras para que lo confirme. El detalle de USDC, tasa, 40 segundos y costo de conversión queda en el panel del dueño (ya se muestra en Movimientos, S-121). Un QR dinámico que ya se pagó se avisa al leerlo, no al tocar Pagar.

## Fuera de alcance

- Negrita real (requiere `entities` o `parse_mode` en `cliente.ts`; queda como siguiente paso). El resalte es de texto plano: renglón propio, etiqueta en mayúsculas y palabras.
- Leer formas nuevas del valor (S-133). Mínimo del valor (S-133).
- "Mis pagos" (S-134). Textos de la bandeja (S-142/S-143).

## Comportamiento y textos exactos

El nombre del comercio pasa por `nombreComercioVisible` (S-131) y va siempre detrás de la etiqueta `Comercio: `, en su propio renglón. La etiqueta reemplaza a las comillas como separador: el nombre nunca abre un renglón ni puede pasar por un mensaje del bot. Se quita "Llave del comercio: …" de los mensajes de la persona (sigue guardada en el intento y la auditoría).

1. **Propuesta, QR con monto** (`propuesta`, paso 2):
   ```
   Comercio: Tienda Don Jose, Pereira (Mercado)
   Valor: $35.000
   Se paga con la plata de Camilo. Toca Pagar para confirmar.
   ```
   Si hay aviso `comercio_nuevo`, el renglón "Es la primera vez que pagas aquí." va antes del último.
2. **Propuesta, valor escrito por la persona** (la entrada trae `montoCop`, o sea, el QR no traía monto):
   ```
   Comercio: Panaderia La Espiga, Pereira (Mercado)
   VALOR QUE ESCRIBISTE: $18.500
   (dieciocho mil quinientos pesos)
   Si está bien, toca Pagar. Si no, toca Cancelar y vuelve a mandar el QR.
   ```
   Las palabras salen de `pesosEnPalabras` (S-131) con el mismo número que va al intento; nunca de un texto de la persona.
3. **Requiere permiso y bloqueado** (`mensajeRequiereExcepcion`, `mensajeBloqueado`): el mismo encabezado de dos renglones (o de tres con el valor escrito) y debajo los motivos de hoy, sin cambios.
4. **Recotización** (`recotizada`): `Comercio: …` / `Valor: $186.000` / `Actualicé la cotización (10:42:15). Toca Pagar para confirmar.` La hora es la de creación de la cotización nueva, en hora de Colombia, con segundos: así cada recotización cambia el texto y Telegram no rechaza la edición por "sin cambios" (fallo B7 de hoy). `MENSAJE_TASA_CAMBIO` pasa a "La cotización se actualizó. Toca Pagar otra vez."
5. **Comprobante** (`comprobante`): `Listo. Pagaste $35.000 en Tienda Don Jose. Pago simulado · comprobante ab12cd34.` (el renglón de cupo restante que ya se añade después no cambia).
6. **Aviso de no coincidencia** (`lineaNoCoincide`): `Ojo: dices que pagas mercado, pero este QR es de Licorera La 30 (Licores). Revisa antes de seguir.`
7. **Pedir el valor** (`MENSAJE_PIDE_MONTO`): `Este QR no trae el valor. Escribe cuánto vas a pagar, por ejemplo 18500 o 18 mil.`
8. **QR ya pagado al leerlo** (`proponerDesdeCadena`): después del chequeo de llave congelada y antes de pedir el valor, si el QR trae `trxid` y ya existe un pago de esa llave con ese `trxid` (`belo_pagos`, `llave_id` + `qr_trxid`), responde `Ese QR ya se pagó. Si es un cobro nuevo, pídele al comercio un QR nuevo.` y devuelve `{ tipo: 'qr_ya_pagado' }`, sin crear intento, sin cotizar y sin botón de permiso. Si la lectura falla, sigue el flujo normal (la función de pago atómica sigue rechazando el doble pago: esta comprobación es de aviso, no de seguridad) y se registra solo el código del error.
- No se borran constantes de `plantillas/pago.ts` que otros archivos importan (`MENSAJE_MONTO_INVALIDO`, `MENSAJE_MONTO_ABANDONADO`). S-133 las copia o reexporta desde `plantillas/monto.ts`; el borrado de las de `pago.ts` va en un commit aparte al final de este ticket, cuando ya nadie las importe (`grep` vacío).
- `ResultadoProponer` gana `qr_ya_pagado`: todo `switch` o cadena de `if` exhaustiva sobre él (en particular en `manejadores/monto.ts`, ya cambiado por S-133, y en `manejadores/foto.ts`) cubre el caso nuevo; `pnpm typecheck` lo exige.

## Integración

- S-133 y S-132 los hace **el mismo constructor, en ese orden**, en la misma rama de trabajo.
- S-132 entra a `main` en **su propio merge** (un solo commit de merge, fácil de revertir con `git revert -m 1`), separado del de S-133.
- Justo después del merge, el orquestador corre el **recorrido real de seis pasos** en Telegram (agente Opus de pruebas de punta a punta). Si algo del guion se rompe, se revierte ese merge antes de seguir.

## Criterios de aceptación

- [ ] Tests de plantillas con los textos exactos 1 a 7 (Don José, Panadería con 18.500, Droguería recotizada, comprobante, Licorera).
- [ ] Ningún mensaje de la persona contiene "USDC", "tasa", "segundos", "Costo de conversión" ni "Llave del comercio" (test sobre `propuesta`, `recotizada`, `mensajeRequiereExcepcion`, `mensajeBloqueado` y `comprobante`).
- [ ] Dos recotizaciones con cotizaciones distintas producen textos distintos.
- [ ] Un nombre de comercio con salto de línea o "Pago aprobado por Camilo" queda en el renglón de `Comercio: ` (test de suplantación existente adaptado sin debilitarlo).
- [ ] Valor escrito: el número del texto, el de las palabras y el del intento guardado son el mismo (test con 18.500 y 1.250.000).
- [ ] QR de la droguería (dinámico, `trxid` DEMO…0001) ya pagado por esa llave: al mandarlo otra vez, mensaje 8, ningún intento nuevo, ninguna cotización. Pagado por **otra** llave: flujo normal.
- [ ] Los tests de la batería (`src/seguridad/`) siguen en verde; si alguno compara textos, se actualiza el texto, no la aserción de seguridad.
- [ ] `pnpm check` en verde.
- [ ] Merge propio en `main` (`git log --merges --oneline -1` lo muestra solo con S-132) y recorrido real de seis pasos en Telegram hecho después de ese merge, con resultado anotado en el Historial.

### Humano (usuario)

- En Telegram real: Don José muestra los tres renglones; Panadería La Espiga con "18500" muestra el valor resaltado y en palabras; en el panel, el movimiento sigue mostrando USDC, tasa y costo de conversión.

## Verificación

```bash
pnpm test -- src/telegram/plantillas src/pagos src/seguridad   # esperado: todos pasan
pnpm check; echo "exit=$?"
```

## Archivos y contratos

Tocar: `src/telegram/plantillas/pago.ts` (+test), `src/pagos/proponer.ts` (+tests). Crear: `src/datos/pagos-qr.ts` (`qrYaPagado(db, llaveId, trxid): Promise<boolean>`, +test).
Contratos: `DatosComercio` gana `montoEscrito: boolean`; `ResultadoProponer` gana `{ tipo: 'qr_ya_pagado' }`; se elimina el campo `llave` de lo que se muestra (sigue en `DatosComercio` si otros lo usan).

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 2 | Plantillas, propuesta de pago y una lectura nueva de datos (tres módulos) |
| Ambigüedad | 1 | Textos fijados; ubicación de la comprobación del QR pagado es local |
| Novedad | 0 | Patrones existentes |
| Riesgo | 2 | Es lo que la persona confirma antes de pagar (dinero) |
| Verificabilidad | 0 | Tests deciden |
| Razonamiento | 1 | Depende de S-131 y S-133 (en orden) |
| **Total** | **6** | Tabla 4-7 → `sonnet`. Riesgo 2 → `revisor-seguridad` obligatorio |

## Shadow

Revisada el 28-nov. Corregido: S-133 en `depende_de` (mismo constructor, en orden); merge propio fácil de revertir seguido del recorrido real de seis pasos; borrado de constantes de `pago.ts` diferido; caso `qr_ya_pagado` en los recorridos exhaustivos. Punto a mirar que sigue: se cambian las comillas de S-114 por la etiqueta `Comercio: ` como separador del nombre del QR.

## Historial

- 28-nov (decisión del usuario): el valor escrito por la persona se ve SIEMPRE resaltado y en palabras, también en la recotización. Se guarda la marca `montoEscrito` en `intentos_pago.decision` (como `recotizado`, sin migración) y la recotización la lee; `montoEscrito` es obligatorio en `DatosComercio`. `confirmar.ts` solo cambia para pasar ese dato al armar el mensaje. Un intento antiguo sin la marca cuenta como no escrito. Reemplaza la línea de "Fuera de alcance/Comportamiento 4" que mostraba la recotización siempre con `Valor:`.
