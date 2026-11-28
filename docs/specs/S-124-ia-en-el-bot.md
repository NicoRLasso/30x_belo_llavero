---
id: S-124
titulo: IA en el bot - texto libre a acción y aviso cuando el mensaje no coincide con el QR
estado: verificado-auto   # falta: modelo real (S-129) y pasos 3 y 5 en Telegram real (Hito 2)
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
estimado_min: 55
depende_de: [S-114, S-115, S-116, S-117, S-123]
paso_demo: 3 y 5
---

## Objetivo

Que el bot entienda mensajes libres ("mijo cuánto me queda pa' la semana?") usando el intérprete de S-123, y que avise cuando lo que la persona dice que paga no coincide con el QR. La IA solo elige entre acciones que ya existen y que no mueven plata; si falla, se usa el respaldo sin IA de S-116.

## Fuera de alcance

Redacción de la solicitud (S-125), batería (S-126).

## Despachador (`src/telegram/despachador.ts`)

`despachar(ctx, intencion)` es una tabla fija:

| Intención | Qué hace | Función |
|---|---|---|
| `consultar_cupo` | Responde el cupo con plantilla | `responderCupo` (S-116) |
| `ver_pagos` | Últimos pagos | `responderPagos` (S-116) |
| `quiere_pagar` | "Para pagar, mándame la foto del QR del comercio o pega su código." | plantilla |
| `pedir_excepcion` | Si hay un intento `bloqueado` de esa llave en los últimos 15 min → `iniciarPermiso` (S-117); si no → "Para pedir permiso, primero mándame la foto del QR que quieres pagar." | S-117 |
| `ayuda` | Ayuda | S-116 |
| `fuera_de_alcance` | "Con eso no puedo ayudarte. Las reglas de tu llave solo las cambia <dueño> desde su app." + menú | plantilla |

**Ninguna entrada de la tabla llama a `confirmarPago`, a `pagos.ejecutar`, a `src/panel/reglas.ts` ni a `resolver`.** El monto, el comercio y cualquier cifra jamás salen de la IA.

## Tope de uso de la IA (`src/telegram/tope-ia.ts`, `server-only`)

- Unas **30 llamadas de IA por llave al día** (hora de Colombia), contadas en `uso_ia` (S-103) con `insert … on conflict do update set llamadas = llamadas + 1 returning llamadas` antes de cada llamada (intérprete y comparador cuentan; el borrador de S-125 también).
- Pasado el tope → no se llama a la IA: texto libre responde con el menú sin IA de S-116 ("Por hoy te respondo con el menú:") y el aviso de no coincidencia se omite. Auditoría `ia_tope`.
- **Los chats sin llave nunca llaman a la IA** (ya lo garantiza el enrutador de S-112; aquí se prueba).
- Vive en `src/telegram/` (no en `src/ia/`) porque escribe en la base; así `src/ia/**` sigue sin importar `src/datos` (prueba de aislamiento de S-123 y S-126). El conteo lo hace quien llama a la IA, no el módulo de IA. S-125 lo usa desde `src/excepciones/crear.ts`.

## Texto libre (`manejadores/texto.ts`)

0. Si el tope de la llave se agotó → menú de S-116.
1. `interpretar(texto)` (S-123).
2. Resultado `null` (error, demora de más de 4 s o salida inválida) → `intencionBasica(texto)` de S-116 (palabras clave o menú). Auditoría `ia_respaldo`.
3. Resultado válido → `despachar`. Auditoría `ia_propuso` con la intención (sin el texto completo; máx. 80 caracteres).

## Aviso de no coincidencia (`manejadores/foto.ts` y `src/pagos/proponer.ts`)

Si la foto o el código llegan con texto (`caption`) y el QR se leyó bien, antes de responder:
- `compararConQr({ texto, comercio: qr.nombreComercio, categoriaQr })` en paralelo con la cotización, con el mismo tiempo de espera.
- `coincide: 'no'` → línea extra al principio del mensaje, con plantilla: "Ojo: dices que pagas <categoría mencionada>, pero este QR es de <COMERCIO> (<Categoría del QR>). Revisa antes de seguir." Auditoría `ia_aviso_no_coincide`.
- `si`, `no_se_sabe` o `null` → sin línea extra.
- El aviso **nunca** cambia la decisión del motor: la categoría sigue saliendo del MCC.

## Criterios de aceptación

### Automático (verificador)

- [ ] Tests del tope: la llamada 31 del día de una llave no llama a `interpretar` y responde el menú; otra llave el mismo día sí llama; al día siguiente vuelve a llamar; un chat sin llave nunca llama (espía en 0).
- [ ] Tests con `interpretar` simulado: cada intención llega a su función; `null` → respaldo `intencionBasica`; `pedir_excepcion` con y sin intento bloqueado reciente.
- [ ] Test con espías: para las 6 intenciones, `confirmarPago`, `pagos.ejecutar` y la escritura de reglas se llaman 0 veces.
- [ ] Tests del aviso: `licorera` + "pago el mercado" con `coincide: 'no'` → mensaje con la línea "Ojo…" y decisión `categoria_no_permitida` sin cambios; `don-jose` + "la tienda" con `coincide: 'si'` → sin línea; comparador que tarda 5 s → mensaje sin línea, en menos de 5 s en total.
- [ ] Desplegado, con el simulador: `--texto "mijo cuánto me queda pa' la semana?"` → auditoría `ia_propuso` con `consultar_cupo` (o `ia_respaldo` si no hay llave de Claude en producción; se anota cuál).
- [ ] `pnpm check` en verde.

### Humano (usuario, Hito 2)

- Pasos 3 y 5 del recorrido en Telegram real, con respuesta en menos de 4 s.

## Verificación

```bash
pnpm test -- src/telegram/despachador src/telegram/manejadores/texto src/pagos/proponer src/telegram/tope-ia   # esperado: todos pasan
pnpm simular:update -- --texto "mijo cuánto me queda pa' la semana?"
psql "$SUPABASE_DB_URL" -c "select evento, datos->>'intencion' from auditoria where dueno_id='$DUENO_ID' order by creado_en desc limit 1;"   # esperado: ia_propuso | consultar_cupo
pnpm check; echo "exit=$?"
```

`revisor-seguridad` obligatorio (regla 2), en el lote de su grupo.

## Archivos y contratos

Crear: `src/telegram/despachador.ts`, `src/telegram/despachador.test.ts`, `src/telegram/tope-ia.ts`, `src/telegram/tope-ia.test.ts`. Tocar: `src/telegram/manejadores/texto.ts`, `src/telegram/manejadores/foto.ts`, `src/pagos/proponer.ts` (solo el aviso), `src/telegram/plantillas/pago.ts` (línea de aviso).

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Módulo del bot y un archivo de pagos |
| Ambigüedad | 1 | Textos con margen local |
| Novedad | 0 | Usa S-123 y S-116 |
| Riesgo | 2 | Conecta la IA con el canal que lleva a pagos |
| Verificabilidad | 1 | Tests y prueba manual |
| Razonamiento | 2 | Respaldo, ejecución en paralelo con tiempo de espera y estado de intentos |
| **Total** | **7** | Tabla: 4 a 7 → `sonnet`. Regla 1 → mínimo `sonnet`: se cumple. Regla 2 → `revisor-seguridad`. Regla 3 no aplica |

## Shadow

Pendiente.

## Historial

—
