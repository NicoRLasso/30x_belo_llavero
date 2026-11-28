---
id: S-136
titulo: El bot solo atiende chats privados, y un botón solo lo puede tocar el dueño del chat
estado: verificado-auto   # falta: revisor de seguridad del lote y prueba en Telegram real
agente: constructor-backend
complejidad:
  alcance: 1
  ambiguedad: 0
  novedad: 0
  riesgo: 2
  verificabilidad: 0
  razonamiento: 1
  total: 4
modelo: sonnet
estimado_min: 30
depende_de: []   # condición de la segunda revisión de seguridad (informe-noche, punto 2). Cambia S-112 (procesar). Entra a main ANTES que S-130 y S-132: cambia los dobles de src/seguridad que ellos también usan
paso_demo: condición para enviar la URL al jurado
---

## Objetivo

Cerrar el hallazgo "el bot atiende grupos": con un enlace de invitación alguien podría vincular una llave a un grupo y cualquier miembro pagaría dentro de las reglas. Desde este ticket, el bot ignora todo lo que no venga de un chat privado, y un botón solo vale si lo toca la misma persona del chat.

## Fuera de alcance

Avisar en el grupo (no se responde nada). Sacar al bot de grupos (lo hace quien administra el grupo). Desactivar "Allow groups" en BotFather: es configuración externa; se anota como paso manual opcional para el usuario.

## Comportamiento

En `src/telegram/procesar.ts#procesarUpdate`, antes de `enrutar` y antes de cualquier lectura de llave:
- `message`: se atiende solo si `message.chat.type === 'private'`. Si falta `type` o es otro (`group`, `supergroup`, `channel`), se ignora.
- `callback_query`: se atiende solo si trae `message`, `message.chat.type === 'private'` y `callback_query.from.id === message.chat.id`. Si no, solo `responderCallback(id)` (para quitar el "cargando") y nada más.
- Lo ignorado deja un registro sin identificadores: `[telegram] update de chat no privado ignorado`.
- `scripts/simular-update.ts` y los dobles de prueba (`src/seguridad/dobles.ts` y fixtures de tests) envían `chat.type: 'private'`.

## Criterios de aceptación

- [ ] Test: mensaje de un `group` con `/start <token válido>` → no se canjea la invitación, no se envía nada, no se lee la llave.
- [ ] Test: mensaje de `supergroup` y mensaje sin `chat.type` → ignorados.
- [ ] Test: callback `pagar:<id>` desde un grupo, o con `from.id` distinto de `chat.id` → solo `responderCallback`; no se llama a `confirmarPago`.
- [ ] Test: el mismo update en chat privado sigue funcionando (regresión).
- [ ] `pnpm simular:update -- --texto "hola"` sigue respondiendo 200 en local.
- [ ] `pnpm check` en verde.

## Verificación

```bash
pnpm test -- src/telegram/procesar src/app/api/telegram/webhook src/seguridad   # esperado: todos pasan
pnpm check; echo "exit=$?"
```

Paso manual opcional para el usuario: en BotFather, desactivar que agreguen el bot a grupos (comando `/setjoingroups`; el nombre exacto lo confirma `investigador` si hace falta). No reemplaza este ticket: el filtro en el código es la defensa.

## Archivos y contratos

Tocar: `src/telegram/procesar.ts` (+test), `scripts/simular-update.ts`, fixtures que construyan updates sin `chat.type`.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Un archivo más fixtures |
| Ambigüedad | 0 | Reglas fijadas |
| Novedad | 0 | Patrón existente |
| Riesgo | 2 | Permisos: quién puede pagar |
| Verificabilidad | 0 | Tests deciden |
| Razonamiento | 1 | Cambia el punto de entrada de todos los updates |
| **Total** | **4** | Tabla 4-7 → `sonnet`. Riesgo 2 → `revisor-seguridad` obligatorio |

## Shadow

Pendiente.

## Historial

—
