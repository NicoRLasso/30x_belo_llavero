---
id: S-137
titulo: Tope de IA que no se reinicia con "Reiniciar demo" (por espacio y global) y pausa mínima entre reinicios
estado: verificado-auto   # migración aplicada el 28-nov (dos pasadas); integración 4 de 4 contra la base real; falta revisor de seguridad del lote
agente: constructor-backend
complejidad:
  alcance: 2
  ambiguedad: 0
  novedad: 0
  riesgo: 2
  verificabilidad: 1
  razonamiento: 2
  total: 7
modelo: sonnet
estimado_min: 50
depende_de: []   # condición de la segunda revisión de seguridad (informe-noche, punto 1). Cambia S-124 (tope-ia) y S-107 (reinicio)
paso_demo: condición para enviar la URL al jurado
---

## Objetivo

Que nadie pueda gastar IA sin tope reiniciando la demo: hoy "Reiniciar demo" recrea las llaves con identificadores nuevos y el contador de 30 llamadas por llave vuelve a cero. Se añade un tope diario por espacio (dueño) y uno global, que no dependen del id de la llave, y una pausa mínima de 60 s entre reinicios del mismo espacio.

## Fuera de alcance

Mensaje específico en el panel para el reinicio rechazado (el panel muestra su error genérico; S-141 no depende de esto). Límite de gasto en la cuenta de Anthropic (lo confirma el usuario).

## Comportamiento

- Migración nueva `supabase/migrations/20261128000600_topes_ia_reinicio.sql` (idempotente, se aplica con `psql` como las demás; la aplica el orquestador):
  - Tabla `uso_ia_dueno (dueno_id uuid, dia date, llamadas int, primary key (dueno_id, dia))` con `on delete cascade` hacia `duenos`.
  - Tabla `uso_ia_global (dia date primary key, llamadas int)`.
  - `uso_ia_consumir` se reemplaza por `uso_ia_consumir_v2(p_dueno_id, p_llave_id, p_dia, p_tope_llave, p_tope_dueno, p_tope_global) returns text`: en una sola transacción comprueba los tres topes (en este orden: global, dueño, llave) y devuelve `'OK'`, `'TOPE_LLAVE'`, `'TOPE_DUENO'` o `'TOPE_GLOBAL'` (el primero que se pase). **Una llamada rechazada no suma a ningún contador**: solo con `'OK'` se suma 1 a los tres (bloqueo de filas con `for update` o `insert … on conflict … where llamadas < tope returning`, de modo que dos llamadas concurrentes no pasen ambas el último cupo). Mismas comprobaciones que hoy (llave del dueño, parámetros). Solo `service_role`. La versión vieja se deja (no se borra en caliente).
  - Columna `espacios.reiniciado_en timestamptz null` y función `espacios_marcar_reinicio(p_dueno_id uuid, p_min_segundos int) returns boolean`: `update … set reiniciado_en = now() where dueno_id = p_dueno_id and (reiniciado_en is null or reiniciado_en < now() - make_interval(secs => p_min_segundos)) returning` → `true` si actualizó. Solo `service_role`.
  - RLS: las tablas nuevas sin políticas para `anon`/`authenticated` (solo el servidor).
- `src/telegram/tope-ia.ts`: `reservarLlamadaIa` llama a `uso_ia_consumir_v2` con `TOPE_LLAMADAS_IA_DIA = 30` (llave), `TOPE_IA_DUENO_DIA = 100`, `TOPE_IA_GLOBAL_DIA = 2000`. Devuelve `true` solo con `'OK'`. La primera vez que se pasa cada tope en el día deja auditoría `ia_tope` con `{ dia, cual }`. Fallo del conteo → `false` (falla cerrado, como hoy).
- **Orden de despliegue (obligatorio).** El código llama a `uso_ia_consumir_v2`, que no existe hasta aplicar la migración, y el tope falla cerrado: si el código llega a `main` (y Vercel lo despliega) antes que la migración, **la IA queda apagada para todos**. Por eso: (1) el orquestador aplica la migración en producción (dos veces, idempotente) y la verifica con la consulta de abajo; (2) solo después se integra el código en `main`. El constructor no hace merge; deja la rama lista y el orden escrito en el Historial.
- `POST /api/demo/reiniciar`: después de validar sesión, origen y cuerpo, llama a `espacios_marcar_reinicio(dueno, 60)`; si devuelve `false` → `429 { ok: false, motivo: 'REINICIO_MUY_SEGUIDO' }` sin reiniciar. El script `pnpm demo:reiniciar` (uso del orquestador) no pasa por esta pausa.

## Criterios de aceptación

- [ ] Tests de `reservarLlamadaIa` con RPC simulado: `'OK'` → true; cada `'TOPE_*'` → false y una auditoría con `cual`; error → false.
- [ ] Test de integración (se omite sin base, como los demás): 101 llamadas del mismo dueño repartidas en 4 llaves → la 101 da `TOPE_DUENO`; reiniciar el espacio (llaves nuevas) no baja el contador del dueño.
- [ ] Test de integración: 10 llamadas concurrentes a `espacios_marcar_reinicio` del mismo dueño → exactamente una `true`.
- [ ] Test de la ruta: segundo reinicio a los 10 s → 429 `REINICIO_MUY_SEGUIDO`; a los 61 s → 200.
- [ ] Test de integración: con el dueño en 100, una llamada más da `TOPE_DUENO` y los contadores de llave, dueño y global **no cambian** (una rechazada no suma); 5 llamadas concurrentes con el dueño en 99 → exactamente una `'OK'`.
- [ ] La migración aplicada dos veces seguidas no falla.
- [ ] La migración está aplicada y verificada en producción **antes** del merge del código a `main` (fecha y hora de ambos en el Historial; el verificador compara con `git log`).
- [ ] `pnpm check` en verde.

## Verificación

```bash
pnpm test -- src/telegram/tope-ia src/app/api/demo/reiniciar   # esperado: todos pasan
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20261128000600_topes_ia_reinicio.sql   # dos veces; esperado: sin error (lo corre el orquestador, ANTES del merge)
psql "$SUPABASE_DB_URL" -At -c "select count(*) from pg_proc where proname in ('uso_ia_consumir_v2','espacios_marcar_reinicio')"   # esperado: 2 (antes del merge)
pnpm check; echo "exit=$?"
```

## Archivos y contratos

Crear: `supabase/migrations/20261128000600_topes_ia_reinicio.sql`. Tocar: `src/telegram/tope-ia.ts` (+test), `src/app/api/demo/reiniciar/route.ts` (+test), `src/datos/tipos-db.ts` (tipos de las funciones nuevas).
Contratos: RPC `uso_ia_consumir_v2`, RPC `espacios_marcar_reinicio`, respuesta 429 de `/api/demo/reiniciar`.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 2 | Migración, IA del bot y ruta del panel; cambia un contrato SQL |
| Ambigüedad | 0 | Valores y nombres fijados |
| Novedad | 0 | Mismo patrón que `uso_ia_consumir` y `espacios_crear_limitado` |
| Riesgo | 2 | Migración de datos y control de gasto |
| Verificabilidad | 1 | Tests más integración contra la base |
| Razonamiento | 2 | Contadores atómicos y concurrencia |
| **Total** | **7** | Tabla 4-7 → `sonnet`. Riesgo 2 → `revisor-seguridad` obligatorio |

## Preguntas abiertas

- Topes de 100 por espacio y 2.000 global por día: propuesta del revisor y del PM; confirmar con el usuario.

## Shadow

Revisada el 28-nov. Corregido: orden fijo (migración aplicada y verificada en producción antes de que el código llegue a `main`, porque el tope falla cerrado); una llamada rechazada no suma a los contadores.

## Historial

- 28-nov, constructor: migración en el commit c652076 (sin aplicar); código en la rama worktree-agent-a6399ce43cb637c26. **Orden obligatorio:** (1) el orquestador aplica la migración dos veces y verifica con la consulta de Verificación (esperado 2); (2) solo después se integra el código en main. Anotar aquí fecha y hora de ambos pasos.
- 28-nov, constructor: desviación de la spec: `uso_ia_dueno.dueno_id` referencia `espacios (dueno_id)` y no `duenos`, porque `reiniciar_espacio` borra y recrea la fila de `duenos` y la cascada vaciaría el contador (incumpliría el criterio "reiniciar no baja el contador"). La fila de `espacios` se conserva en el reinicio.
