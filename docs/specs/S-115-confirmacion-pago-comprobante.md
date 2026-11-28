---
id: S-115
titulo: Confirmación con botón, recotización si venció y comprobante
estado: verificado-auto   # falta: doble toque y recotización a los 45 s en Telegram real (Hito 1)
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
depende_de: [S-114]
paso_demo: 2 y 4
---

## Objetivo

Que tocar **Pagar** ejecute el pago una sola vez, solo desde el chat dueño de la llave, revisando de nuevo las reglas; que si la cotización venció (más de 40 s) el bot vuelva a cotizar y pida confirmar otra vez; y que Gloria reciba el comprobante con lo que le queda.

## Fuera de alcance

Aprobación del dueño (S-118 deja el intento en `aprobado_excepcion` y reenvía el botón; este ticket solo lo acepta).

## Flujo (`src/pagos/confirmar.ts` y `manejadores/callback-pago.ts`)

`pagar:<intentoId>`:
1. `responderCallback` de inmediato (técnico §3); si falla, el flujo sigue (envíos tolerantes de S-112).
2. Carga el intento. No existe, o su llave no tiene `telegram_chat_id === chatId` → "Ese botón ya no es válido." y termina (protege contra `callback_data` falsificado).
3. Estado `pagado` → "Este pago ya se hizo." (sin volver a pagar). Estado `cancelado`, `bloqueado` o `en_excepcion` → "Ese botón ya no es válido."
4. Vuelve a evaluar con `evaluar` (S-104), con `excepcionAprobada = estado === 'aprobado_excepcion'`. Si ya no es `permitido` (por ejemplo, se congeló la llave o se gastó el cupo en otro pago) → edita el mensaje con el motivo, intento `cancelado`.
5. Swap ausente o vencido → `cotizar` de nuevo, guarda el `swap_id` nuevo y **edita el mensaje** con la plantilla `recotizada`: "La cotización anterior venció. Nueva tasa: 3.594,58, bloqueada por 40 segundos. Se pagan con 51,75 USDC." con los mismos botones. Termina (Gloria confirma otra vez).
6. `belo_ejecutar_pago(intento, swap, clave = 'intento:' + intentoId)` (S-106; el permiso lo deduce la base de la solicitud aprobada, este módulo no lo envía). Errores: `COTIZACION_VENCIDA` (carrera) → paso 5; `SUPERA_*`, `LLAVE_NO_ACTIVA`, `PERMISO_INVALIDO` → motivo y `cancelado`; `SALDO_INSUFICIENTE` → "<dueño> no tiene saldo suficiente ahora." y `cancelado`; `QR_YA_PAGADO` → "Ese QR ya se pagó."
7. Éxito → edita el mensaje con el comprobante sin botones (`comprobante`): "Listo. Pagaste $35.000 a TIENDA DON JOSE. Se convirtieron 9,74 USDC. Comprobante: <8 primeros caracteres del id>." y envía "Te quedan $393.000 de $800.000 este mes." Resultado `repetido: true` → "Este pago ya se hizo." Auditoría `pago_ejecutado`.

`cancelar:<intentoId>`: mismas comprobaciones 1 y 2; si está `propuesto`, `bloqueado` o `aprobado_excepcion` → `cancelado` y edita "Pago cancelado. No se movió plata."

**Única entrada a `pagos.ejecutar`:** `src/pagos/confirmar.ts`, y solo lo importa `manejadores/callback-pago.ts`. S-126 lo comprueba.

## Criterios de aceptación

### Automático (verificador)

- [ ] Tests con reloj falso y dependencias simuladas: pagar a los 10 s → comprobante; a los 41 s → mensaje recotizado con swap nuevo y sin pago; luego pagar → comprobante.
- [ ] Test: dos `pagar:` del mismo intento casi simultáneos → un solo movimiento; el segundo recibe "Este pago ya se hizo."
- [ ] Test: `pagar:` desde otro `chatId` → "Ese botón ya no es válido." y ninguna llamada a `ejecutar`.
- [ ] Test: llave congelada entre la propuesta y el botón → no paga.
- [ ] Test: intento `aprobado_excepcion` con solicitud aprobada que supera el tope → paga.
- [ ] Desplegado, con el simulador: tras proponer `don-jose` (S-114), `pnpm simular:update -- --callback "pagar:<id>" --repetir` → un solo movimiento para ese intento; un intento nuevo esperado 45 s antes de `pagar:` → el intento tiene un `swap_id` distinto y ningún movimiento; un segundo `pagar:` → movimiento.
- [ ] `pnpm check` en verde.

### Humano (usuario, Hito 1)

- Paso 2 del recorrido completo desde Telegram real, tocando **Pagar** dos veces rápido.
- Esperar 45 s antes de pagar y ver el mensaje de recotización.

## Verificación

```bash
pnpm test -- src/pagos/confirmar src/telegram/manejadores/callback-pago   # esperado: todos pasan
ID=$(curl -s -b "$COOKIE_JAR" "$APP_URL/api/panel/estado" | jq -r '.intentos[] | select(.estado=="propuesto") | .id' | head -1)
pnpm simular:update -- --callback "pagar:$ID" --repetir
psql "$SUPABASE_DB_URL" -c "select count(*) from movimientos where intento_id='$ID';"   # esperado: 1
pnpm check; echo "exit=$?"
```

`revisor-seguridad` obligatorio (regla 2), en el lote de su grupo.

## Archivos y contratos

Crear: `src/pagos/confirmar.ts`, `src/pagos/confirmar.test.ts`. Tocar: `src/telegram/manejadores/callback-pago.ts` (reemplaza el stub), `src/telegram/plantillas/pago.ts` (añade `recotizada` y `comprobante`).
Contrato nuevo: `confirmarPago(ctx, intentoId)` y `cancelarIntento(ctx, intentoId)`.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Módulo de pagos y un manejador |
| Ambigüedad | 1 | Textos con margen local |
| Novedad | 0 | Usa piezas ya construidas |
| Riesgo | 2 | Ejecuta el pago |
| Verificabilidad | 1 | Tests y prueba manual |
| Razonamiento | 2 | Vencimiento, recotización, carreras e idempotencia |
| **Total** | **7** | Tabla: 4 a 7 → `sonnet`. Regla 1 → mínimo `sonnet`: se cumple. Regla 2 → `revisor-seguridad`. Regla 3 no aplica |

## Shadow

Pendiente.

## Historial

—
