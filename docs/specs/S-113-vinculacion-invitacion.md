---
id: S-113
titulo: Vinculación de la llave por enlace de invitación de un solo uso, dentro del espacio del visitante
estado: verificado-auto   # falta: abrir el enlace desde Telegram real (Hito 1)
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
estimado_min: 45
depende_de: [S-103, S-106, S-110a, S-112, tecnico-llavero §3]
paso_demo: 1 ("Camilo vuelve a invitar a Gloria") y "Pruébalo tú" paso 2
---

## Objetivo

Que el visitante, desde su propio espacio, obtenga un enlace `https://t.me/<bot>?start=<token>` de un solo uso que caduca en 24 h, y que al abrirlo su chat de Telegram quede atado a la llave de Gloria **de ese espacio**. Un chat está vinculado a un solo espacio a la vez: si el jurado prueba dos veces, el chat se mueve al espacio nuevo.

## Fuera de alcance

El botón en el panel (S-120) y el recuadro "Pruébalo tú" (S-119). Menú (S-116).

## Contratos (`src/vinculacion/invitaciones.ts`, `server-only`)

```ts
export async function crearInvitacion(p: { duenoId: string; llaveId: string }): Promise<{ enlace: string; expiraEn: string }>;
export async function aceptarInvitacion(p: { token: string; chatId: number }): Promise<
  { ok: true; llave: { id: string; nombre: string }; nombreDueno: string; disponibleCop: number; movidoDesdeOtroEspacio: boolean }
  | { ok: false; motivo: 'INVALIDA' | 'VENCIDA' | 'USADA' | 'LLAVE_CONGELADA' }>;
```
- Token: 32 bytes aleatorios en base64url (43 caracteres, dentro de `A-Z a-z 0-9 _ -` y 64 máximo, técnico §3). Se guarda **solo el hash SHA-256**; el token en claro solo existe en la respuesta a quien lo pidió.
- `crearInvitacion`: la llave debe ser de `duenoId`; marca usadas las invitaciones anteriores sin usar de esa llave; `expiraEn = ahora + 24 h`.
- `aceptarInvitacion` es **una función SQL atómica** `aceptar_invitacion(p_token_hash text, p_chat bigint)` (`supabase/migrations/20261128000400_invitaciones.sql`, `security definer`, `execute` revocado a `public`, `anon` y `authenticated`), en una transacción:
  1. Invitación válida, sin usar y no vencida (si no, el motivo); la llave no está `congelada` (si no, `LLAVE_CONGELADA`).
  2. Si el chat ya está en otra llave (de este u otro espacio): esa llave pasa a `telegram_chat_id = null`, `estado = 'invitada'`, `nota_estado = 'El chat de Telegram se vinculó a otro espacio de prueba'`, y se borra la conversación de ese chat. Mismo `update`, antes de vincular.
  3. Marca la invitación usada; la llave toma `telegram_chat_id = p_chat`, `estado = 'activa'`, `nota_estado = null`.
  4. Auditoría `llave_vinculada` en el espacio nuevo y `chat_movido` en el anterior.
- Por qué la invitación no se crea al sembrar (la adenda lo proponía): solo se guarda el hash, así que un enlace creado al sembrar no se podría volver a mostrar. Se crea cuando el visitante toca "Abrir el bot como Gloria" en su página; el efecto que pedía la adenda se mantiene: solo ese visitante ve su enlace.

`src/telegram/manejadores/start.ts`:
- `/start <token>` → `aceptarInvitacion`. Éxito: "Hola, Gloria. Te damos la bienvenida a Belo Llavero. Camilo te dio una llave: puedes pagar en tiendas con su plata, sin tener cuenta ni tarjeta. Tienes $428.000 disponibles este mes. Para pagar, mándame la foto del código QR de la tienda. Yo leo cuánto es y tú confirmas. Camilo ve cada pago y decide lo que se salga de las reglas." Si `movidoDesdeOtroEspacio`, una línea más: "Este chat estaba vinculado a otro espacio de prueba; ahora quedó en este." Plantillas en `src/telegram/plantillas/vinculacion.ts`. Errores: un mensaje fijo por motivo, sin decir si el token existió.
- `/start` sin token: con llave → "Ya tienes tu llave activa."; sin llave → mensaje de chat sin llave.

`scripts/crear-invitacion.ts` (`pnpm demo:invitacion -- --espacio <uuid> [--solo-token]`): sin opciones imprime el enlace y el token; con **`--solo-token`** imprime solo el token, en una línea y sin nada más, para usarlo en `$(…)` con el simulador de S-112. Lo corre el orquestador o el verificador.

## Criterios de aceptación

### Automático (verificador)

- [ ] `supabase/pruebas/invitaciones.sql` (con `rollback`): aceptar una vez → ok; otra vez → `USADA`; vencida → `VENCIDA`; token inventado → `INVALIDA`; llave congelada → `LLAVE_CONGELADA`; **chat ya vinculado en el espacio A que acepta una invitación del espacio B → queda en B, A queda `invitada` sin chat**. Imprime 6 `OK`.
- [ ] Concurrencia, aparte del `.sql`: `src/vinculacion/concurrencia.test.ts` (corre contra la base solo si hay `SUPABASE_DB_URL`) lanza dos `aceptarInvitacion` simultáneas con el mismo token y chats distintos → solo una vincula. Imprime `OK concurrencia`.
- [ ] En la base solo hay `token_hash`.
- [ ] Con un espacio del verificador: `pnpm demo:invitacion -- --espacio $DUENO_ID` → token; `pnpm simular:update -- --start <token>` → Gloria de ese espacio `activa` con `telegram_chat_id = 990000001`; repetir con un segundo espacio → el chat pasa al segundo y el primero queda `invitada`.
- [ ] `pnpm check` en verde.

### Humano (usuario, Hito 1)

- Abrir el enlace desde Telegram real → saludo con el disponible; el panel muestra a Gloria `Activa`. Abrirlo otra vez → "enlace ya usado".

## Verificación

```bash
set -a; . ./.env.local; set +a
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/pruebas/invitaciones.sql | grep -c '^OK'   # esperado: 6
pnpm test -- src/vinculacion src/telegram/manejadores/start      # incluye concurrencia.test.ts: OK concurrencia
TOKEN=$(pnpm -s demo:invitacion -- --espacio "$DUENO_ID" --solo-token)
pnpm simular:update -- --start "$TOKEN"
psql "$SUPABASE_DB_URL" -c "select estado, telegram_chat_id from llaves where dueno_id='$DUENO_ID' and nombre='Gloria';"   # esperado: activa | 990000001
pnpm check; echo "exit=$?"
```

`revisor-seguridad` obligatorio (regla 2), en el lote de su grupo: token, hash, atomicidad y el movimiento de chat entre espacios.

## Archivos y contratos

Crear: `src/vinculacion/invitaciones.ts`, `src/vinculacion/invitaciones.test.ts`, `src/vinculacion/concurrencia.test.ts`, `supabase/migrations/20261128000400_invitaciones.sql`, `supabase/pruebas/invitaciones.sql`, `src/telegram/plantillas/vinculacion.ts`, `scripts/crear-invitacion.ts`. Tocar: `src/telegram/manejadores/start.ts` (reemplaza el stub).
Contratos nuevos: `crearInvitacion`, `aceptarInvitacion`.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Un módulo, una función SQL y un manejador |
| Ambigüedad | 1 | Textos con margen local |
| Novedad | 0 | Patrones de S-103, S-106 y S-112 |
| Riesgo | 2 | Identidad: quién puede gastar con la llave |
| Verificabilidad | 1 | SQL, simulador y consulta |
| Razonamiento | 2 | Token de un solo uso, vencimiento, concurrencia y movimiento entre espacios |
| **Total** | **7** | Tabla: 4 a 7 → `sonnet`. Regla 1 → mínimo `sonnet`: se cumple. Regla 2 → `revisor-seguridad`. Regla 3 no aplica |

## Shadow

Adenda: la vinculación mueve el chat a la llave nueva en la misma sentencia atómica. Aplicado. "La invitación se crea al sembrar": rebatido arriba (solo se guarda el hash; se crea a pedido del visitante); rebate aceptado.
Aprobada en segunda ronda; corrección menor aplicada (`--solo-token` en el contrato; concurrencia fuera del `.sql`).

## Historial

—
