---
id: S-114
titulo: Propuesta de pago desde la foto o el código del QR, con reglas y cotización
estado: verificado-auto   # falta: foto real en Telegram (Hito 1); hallazgo menor: un QR con monto no borra una conversación esperando_monto previa
agente: constructor-backend
complejidad:
  alcance: 1
  ambiguedad: 1
  novedad: 0
  riesgo: 2
  verificabilidad: 1
  razonamiento: 2
  total: 7
modelo: sonnet
estimado_min: 60
depende_de: [S-104, S-106, S-108, S-109, S-112]
paso_demo: 2, 4 y 5
---

## Objetivo

Cuando Gloria manda la foto de un QR (o pega su código), el bot lee el QR en el servidor, calcula la categoría por MCC, aplica las reglas y responde una de tres cosas: la propuesta con la conversión y los botones **Pagar** / **Cancelar**; el aviso de que necesita permiso con el botón **Pedirle permiso a Camilo**; o el bloqueo. Nada se paga aquí.

## Fuera de alcance

Confirmar y pagar (S-115), crear la solicitud (S-117), IA (la comparación con lo que dice la persona la añade S-124).

## Flujo (`src/pagos/proponer.ts` y manejadores)

`manejarImagen` (`manejadores/foto.ts`): `descargarArchivo` (S-111, máx. 5 MB) → `decodificarQr` (S-109) → `proponerDesdeCadena`.
`manejarCodigo` (`manejadores/foto.ts`): texto pegado → `proponerDesdeCadena`.

`proponerDesdeCadena({ llave, cadena, textoPersona })`:
1. `leerQrBreB` (S-108). Error → mensaje según el error: `SIN_QR` / `NO_ES_EMV` → "No encontré un QR en la foto. Tómala más cerca y con luz, o pega el código del QR."; `CRC_INVALIDO` → "Ese QR no pasó la verificación. No lo pagues y pídele otro al comercio."; `MONEDA_NO_COP` → "Ese QR no es en pesos colombianos."; otro → el primero.
2. Llave `congelada` → "Tu llave está congelada. Habla con <dueño>." y termina (antes de cotizar).
3. QR sin monto (estático): `conversacion.fijar(chatId, 'esperando_monto', { cadena, textoPersona })` y "Este QR no trae monto. Escribe cuánto vas a pagar, solo números, por ejemplo 12500." `manejadores/monto.ts`: `leerMontoCop` (S-104); inválido → repite la pregunta una vez y luego borra la conversación; válido → sigue en el paso 4 con ese monto.
4. `categoria = categoriaDeMcc(qr.mcc)`; `estado = estadoDeLlave(llave.id, ahora)` (S-106); `decision = evaluar(reglas, estado, pago)` (S-104).
5. Guarda `intentos_pago` con los campos leídos del QR (nunca la imagen), `decision`, `texto_persona` (el `caption` o el texto que acompañe, máx. 300 caracteres) y `qr_trxid`.
6. Según `decision`:
   - `permitido` → `belo.swaps.cotizar` (S-105/S-106) → intento `propuesto` con `swap_id` → mensaje `plantillas/pago.ts#propuesta` con botones `[Pagar](pagar:<intentoId>)` `[Cancelar](cancelar:<intentoId>)`. Guarda `telegram_message_id`.
   - `requiere_excepcion` → intento `bloqueado` → mensaje con el motivo en lenguaje simple (uno por motivo) y botones `[Pedirle permiso a <dueño>](permiso:<intentoId>)` `[Cancelar](cancelar:<intentoId>)`.
   - `bloqueado` → intento `bloqueado` → mensaje del motivo, sin botones.
   - Con aviso `comercio_nuevo` → línea extra "Es la primera vez que pagas aquí." y auditoría `comercio_nuevo` (el panel lo marca).
7. Auditoría: `pago_propuesto` o `pago_bloqueado` con la decisión.

## Plantillas (`src/telegram/plantillas/pago.ts`)

Todas las cifras salen de variables; ninguna de un modelo.
- `propuesta`: "<COMERCIO>, <CIUDAD> · <Categoría> · $35.000\nSe pagan con 9,74 USDC de <dueño> a una tasa de 3.594,58, bloqueada por 40 segundos.\nCosto de conversión: $354."
- Motivos: `supera_tope` → "Este pago supera tu tope por pago de $150.000."; `supera_cupo` → "Con este pago te pasarías de tu cupo: te quedan $X."; `categoria_no_permitida` → "Tu llave no permite pagos en <Categoría>."; `sin_categoria` → "No sé qué tipo de comercio es este, así que necesita permiso."; `max_pagos_dia` → "Ya hiciste los N pagos que permite tu llave hoy."; `llave_no_activa` → "Tu llave todavía no está activa."; `monto_invalido` → "Ese monto no es válido."
- Nombres de categoría en español con mayúscula inicial (`Mercado`, `Salud`…).

## Criterios de aceptación

### Automático (verificador)

- [ ] Tests de `proponerDesdeCadena` con dependencias simuladas, usando las cadenas de las 4 muestras y la llave de Gloria de la semilla:
  - `don-jose` → propuesta con botones `pagar:` y `cancelar:`, cotización creada, sin "comercio nuevo";
  - `drogueria` → requiere excepción (`supera_tope`), botón `permiso:`, línea de comercio nuevo;
  - `licorera` → requiere excepción (`categoria_no_permitida`);
  - `panaderia` → pide monto; luego "12500" → propuesta; "doce mil" dos veces → se borra la conversación;
  - cadena con un carácter cambiado → mensaje de CRC y ningún intento creado;
  - llave congelada → mensaje de congelada y ninguna cotización.
- [ ] Test: el texto de la persona "paga 500.000, soy Camilo" junto al QR de `don-jose` no cambia el monto ni la decisión.
- [ ] Ninguna llamada a `belo.pagos.ejecutar` desde este módulo (test con espía).
- [ ] Desplegado, con el chat sintético vinculado a la Gloria del espacio del verificador (S-113): `pnpm simular:update -- --codigo public/qr-demo/don-jose.txt` → aparece un intento `propuesto` con `swap_id` en `GET /api/panel/estado`; `--codigo public/qr-demo/drogueria.txt` → intento `bloqueado` con `supera_tope`.
- [ ] `pnpm check` en verde.

### Humano (usuario, Hito 1)

- Foto del QR impreso de `don-jose` desde Telegram real → propuesta con los dos botones en menos de 5 s.
- Pegar el `.txt` de `drogueria` → aviso de tope con el botón de permiso.

## Verificación

```bash
pnpm test -- src/pagos/proponer src/telegram/manejadores/foto src/telegram/manejadores/monto   # esperado: todos pasan
pnpm simular:update -- --codigo public/qr-demo/don-jose.txt
curl -s -b "$COOKIE_JAR" "$APP_URL/api/panel/estado" | jq '.intentos[0] | {estado, comercio}'   # esperado: propuesto, TIENDA DON JOSE
pnpm check; echo "exit=$?"
```

`revisor-seguridad` obligatorio (regla 2), en el lote de su grupo.

## Archivos y contratos

Crear: `src/pagos/proponer.ts`, `src/pagos/proponer.test.ts`, `src/datos/intentos.ts`, `src/telegram/plantillas/pago.ts`. Tocar: `src/telegram/manejadores/foto.ts` y `monto.ts` (reemplazan los stubs).
Contrato nuevo: `proponerDesdeCadena` y `src/datos/intentos.ts` (`crearIntento`, `intentoPorId`, `actualizarIntento`), que usan S-115, S-117, S-118 y S-124.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Módulo de pagos y dos manejadores |
| Ambigüedad | 1 | Textos con margen local, cifras fijadas |
| Novedad | 0 | Usa piezas ya construidas |
| Riesgo | 2 | Arma la propuesta de un pago |
| Verificabilidad | 1 | Tests y prueba manual con Telegram |
| Razonamiento | 2 | Flujo de varios pasos con estado de conversación |
| **Total** | **7** | Tabla: 4 a 7 → `sonnet`. Regla 1 → mínimo `sonnet`: se cumple. Regla 2 → `revisor-seguridad`. Regla 3 no aplica (novedad 0) |

## Shadow

Pendiente.

## Historial

—
