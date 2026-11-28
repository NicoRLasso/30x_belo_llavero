---
id: S-120
titulo: Panel - reglas, congelar e invitar por HTTP, y recuadro "Pruébalo tú"
estado: verificado-auto   # falta: prueba con Telegram real y clic en navegador (Hito 1); repetir "congelar no paga un intento propuesto" con S-115
agente: constructor-web
complejidad:
  alcance: 1
  ambiguedad: 1
  novedad: 0
  riesgo: 2
  verificabilidad: 1
  razonamiento: 1
  total: 6
modelo: sonnet
estimado_min: 50
depende_de: [S-104, S-113, S-119]
paso_demo: 1 (invitar), 5 (congelar) y "Pruébalo tú"
---

## Objetivo

Que el visitante, y solo él con la sesión de su espacio, cambie las reglas de sus llaves, las congele o descongele con un toque y obtenga el enlace del bot para Gloria. Es el **único** camino para cambiar reglas; no existe ninguno por chat. Todo por Route Handlers, para que el `verificador` lo opere con curl.

## Fuera de alcance

Crear llaves nuevas (vienen de la siembra), movimientos (S-121).

## Rutas (`src/app/api/panel/llaves/[id]/…`, `params` es una `Promise`)

Todas: `exigirDueno()` (S-110a); la llave debe ser de ese espacio (si no, 404); escriben con el cliente admin; auditoría con actor `dueno`; cuerpo validado con zod.
- `POST …/reglas` `{ periodo, cupoCop, topePagoCop, categorias, maxPagosDia }`: enteros; cupo 10.000 a 5.000.000; tope 1.000 a cupo; al menos una categoría y solo valores válidos (sin `sin_categoria`); pagos por día 1 a 20. 400 con errores por campo.
- `POST …/estado` `{ estado: 'congelada' | 'activa' }`: congelar siempre; descongelar solo con `telegram_chat_id` (si no, queda `invitada`).
- `POST …/invitacion` → `{ enlace, expiraEn }` con `crearInvitacion` (S-113). El token en claro solo viaja en esta respuesta.

La lógica de escritura vive en `src/panel/reglas.ts` (`server-only`; S-126 comprueba que nada de `src/telegram/**` ni `src/ia/**` lo importa).

## Páginas y componentes

- `/panel/llaves/[id]`: encabezado con nombre, relación, ciudad y estado; botón grande **Congelar** / **Descongelar**; **Invitar** (enlace, botón "Copiar", "Caduca en 24 horas. Sirve una sola vez.", y el QR del enlace solo detrás de un botón "Mostrar QR", para no proyectarlo por descuido); formulario de reglas con errores por campo; "Volver".
- `PruebaloTu.tsx` (hueco de S-119), visible solo mientras Gloria no tenga chat: "Pruébalo tú en tres pasos: 1. Este es el panel de Camilo, el dueño. 2. Abre el bot como Gloria, la mamá: [Abrir el bot como Gloria]. 3. Mándale una foto de uno de los QR de muestra: [Ver QR de muestra]." El botón 2 llama a `POST …/invitacion` de la llave de Gloria y abre `t.me` en otra pestaña (en el celular, el QR del enlace detrás de "Mostrar QR").

## Criterios de aceptación

### Automático (verificador)

- [ ] Con la cookie del espacio del verificador: `POST …/reglas` con tope 200.000 → 200 y la base lo refleja; tope mayor que el cupo, cupo 0 o sin categorías → 400 con errores por campo y nada cambia.
- [ ] `POST …/estado` `congelada` → la llave queda congelada; luego `pnpm simular:update -- --codigo public/qr-demo/don-jose.txt` no crea cotización (intento `bloqueado` o ninguno).
- [ ] `POST …/invitacion` → enlace `https://t.me/<TELEGRAM_BOT_USERNAME>?start=<43 caracteres>`.
- [ ] Con la cookie de **otro** espacio, las tres rutas sobre esa llave → 404; sin cookie → 401.
- [ ] `curl -b "$COOKIE_JAR" $APP_URL/panel` contiene "Pruébalo tú" mientras Gloria no tenga chat.
- [ ] `pnpm check` en verde.

### Humano (usuario, Hito 1)

- Cambiar el tope desde el formulario y ver el tope nuevo con "¿Cuánto me queda?" en Telegram real.
- Congelar y descongelar con Telegram al lado.
- "Abrir el bot como Gloria" vincula el Telegram real (S-113).

## Verificación

```bash
LLAVE=$(curl -s -b "$COOKIE_JAR" "$APP_URL/api/panel/estado" | jq -r '.llaves[] | select(.nombre=="Gloria") | .id')
curl -s -b "$COOKIE_JAR" -X POST "$APP_URL/api/panel/llaves/$LLAVE/reglas" -H 'Content-Type: application/json' -d '{"periodo":"mensual","cupoCop":800000,"topePagoCop":900000,"categorias":["mercado"],"maxPagosDia":5}' -o /dev/null -w "%{http_code}\n"   # esperado: 400
curl -s -b "$COOKIE_JAR" -X POST "$APP_URL/api/panel/llaves/$LLAVE/invitacion" | jq -r .enlace | grep -cE '^https://t\.me/.+\?start=[A-Za-z0-9_-]{43}$'   # esperado: 1
curl -s -o /dev/null -w "%{http_code}\n" -X POST "$APP_URL/api/panel/llaves/$LLAVE/estado" -d '{"estado":"congelada"}'   # esperado: 401
pnpm test -- src/app/api/panel/llaves src/panel
pnpm check; echo "exit=$?"
```

`revisor-seguridad` obligatorio (regla 2), en el lote de su grupo: permisos y aislamiento de las rutas.

## Archivos y contratos

Crear: `src/app/api/panel/llaves/[id]/{reglas,estado,invitacion}/route.ts`, tests, `src/panel/reglas.ts`, `src/app/panel/llaves/[id]/page.tsx`, `src/componentes/panel/{FormReglas,BotonCongelar,Invitacion}.tsx`. Tocar: `src/componentes/panel/PruebaloTu.tsx` (reemplaza el vacío de S-119).
Contratos nuevos: las tres rutas de arriba.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Rutas, una página y componentes de un módulo |
| Ambigüedad | 1 | Diseño del formulario con margen local |
| Novedad | 0 | Patrones de S-110a y S-119 |
| Riesgo | 2 | Permisos: cambia reglas, congela e invita |
| Verificabilidad | 1 | curl y tests |
| Razonamiento | 1 | Depende de S-113 y S-119 |
| **Total** | **6** | Tabla: 4 a 7 → `sonnet`. Regla 1 → mínimo `sonnet`: se cumple. Regla 2 → `revisor-seguridad`. Regla 3 no aplica |

## Shadow

Ronda 1: criterios humanos separados (C5); el QR de invitación no se proyecta. Aplicado.

## Historial

—
