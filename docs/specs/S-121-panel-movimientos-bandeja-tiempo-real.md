---
id: S-121
titulo: Panel - movimientos con costo de conversión, bandeja de excepciones y tiempo real aislado por espacio
estado: verificado-auto   # falta: indicador En vivo y llegada de la solicitud en navegador real (Hito 1)
agente: constructor-web
complejidad:
  alcance: 1
  ambiguedad: 1
  novedad: 1
  riesgo: 1
  verificabilidad: 1
  razonamiento: 1
  total: 6
modelo: sonnet
estimado_min: 60
depende_de: [S-118, S-119, S-120, tecnico-llavero §6, adenda §10]
paso_demo: 1, 2, 4 y 5 (el panel cambia solo mientras Gloria usa Telegram)
---

## Objetivo

Que el visitante vea cada pago con lo que costó convertirlo, resuelva las excepciones con tres botones, y que todo se actualice solo cuando algo pasa en Telegram, **recibiendo solo los eventos de su espacio**.

Se puede **construir** en paralelo con S-118 contra su contrato (`POST /api/panel/excepciones/[id]`); la verificación de la bandeja espera a que S-118 esté verificada.

## Fuera de alcance

Tarjeta comparativa (S-122). Filtros, búsqueda, paginación.

## Movimientos (`src/componentes/panel/Movimientos.tsx`)

Últimos 15 del espacio, más reciente arriba. Por fila: fecha y hora (Colombia), persona, comercio y ciudad, chip de categoría, **monto en pesos** grande y, en gris, "9,74 USDC · tasa 3.594,58 · costo de conversión $354". Chips "Comercio nuevo" y "Excepción aprobada por Camilo". Lectura por RLS.

## Bandeja (`src/componentes/panel/Bandeja.tsx`)

Solo con solicitudes `pendiente`. Por solicitud: persona, comercio, monto, motivos en lenguaje simple, `borrador.resumen` y, bajo cada botón, el texto de su opción. Etiqueta "Redactado por IA a partir de tus datos" (`borrador_origen = 'ia'`) o "Resumen automático". Botones **Aprobar esta vez**, **Subir el límite** (solo si `opciones.subirLimite` no es nulo; campo numérico con el monto del pago como valor inicial), **Rechazar** → `POST /api/panel/excepciones/[id]` (S-118). Deshabilitados mientras esperan. 409 → "Ya estaba resuelta". `aviso: 'fallo_envio'` → "Resuelta, pero no pudimos avisar por Telegram."

## Tiempo real (`src/componentes/panel/TiempoReal.tsx`)

Componente cliente montado una vez en `src/app/panel/layout.tsx`:
1. `crearClienteNavegador()` (S-110a).
2. `supabase.auth.getSession()` y **`supabase.realtime.setAuth(session.access_token)` antes de `.subscribe()`** (adenda §10: no está verificado que el cliente lo haga solo).
3. `postgres_changes` de `movimientos`, `solicitudes_excepcion`, `llaves` y `belo_saldos` con filtro `dueno_id=eq.<duenoId>` (además de RLS).
4. Ante cualquier evento, `router.refresh()` con antirrebote de 300 ms. Indicador "En vivo" o "Reconectando". Si la suscripción falla, `router.refresh()` cada 5 s y se indica.

## Criterios de aceptación

### Automático (verificador)

- [ ] En un espacio recién sembrado, `curl -b "$COOKIE_JAR" $APP_URL/panel` contiene 7 movimientos con "costo de conversión".
- [ ] `grep` en `TiempoReal.tsx`: `setAuth` aparece antes de `subscribe`.
- [ ] **Aislamiento del tiempo real (obligatorio)**: `scripts/probar-tiempo-real.ts` (creado aquí, usa `supabase-js` en Node con la llave publicable) crea dos espacios A y B con `POST /api/espacios` (guardando las cookies y el `access_token` de cada uno), se suscribe con cada uno tras `setAuth`, congela la llave de Tía Marta de A con `POST /api/panel/llaves/<id>/estado` y la cookie de A, y comprueba que A recibe el evento de `llaves` en menos de 5 s y **B no recibe ninguno** en 10 s. Imprime `OK aislado`.
  - Cómo saca el script el `access_token` de la cookie de `@supabase/ssr` (`sb-<ref>-auth-token`, adenda I-7 §2): la cookie puede venir **en trozos** (`sb-<ref>-auth-token.0`, `.1`, …) que se concatenan en orden, y su valor puede venir con el prefijo `base64-` seguido de JSON en base64url. Se unen los trozos, se quita el prefijo y se decodifica si lo tiene, se parsea el JSON y se toma `access_token`. Esta lógica va en `src/auth/cookie-sesion.ts`, probada con un test unitario (`src/auth/cookie-sesion.test.ts`, con un valor en un trozo y otro en dos), y el script la importa.
- [ ] Los eventos **DELETE** no se usan para nada visible (no pasan por RLS, adenda I-7 §7): `grep` confirma que la suscripción no filtra ni muestra datos de eventos `DELETE`; cualquier evento solo dispara `router.refresh()`.
- [ ] `pnpm check` en verde.

### Humano (usuario, Hito 1)

- Con el panel abierto y sin tocarlo: el pago del paso 2 aparece y el saldo baja en menos de 3 s.
- La solicitud del paso 4 aparece sola; "Aprobar esta vez" la saca de la bandeja y llega el botón a Telegram.
- Congelar en otra pestaña cambia el chip aquí.

## Verificación

```bash
curl -s -b "$COOKIE_JAR" "$APP_URL/panel" | grep -o "costo de conversión" | wc -l    # esperado: 7 o más
grep -n "setAuth\|subscribe" src/componentes/panel/TiempoReal.tsx                     # esperado: setAuth en una línea anterior a subscribe
pnpm tsx scripts/probar-tiempo-real.ts                                                # esperado: OK aislado
pnpm check; echo "exit=$?"
```

## Archivos y contratos

Tocar: `src/componentes/panel/Movimientos.tsx`, `Bandeja.tsx` (reemplazan los vacíos de S-119), `src/app/panel/layout.tsx` (monta `TiempoReal`). Crear: `src/componentes/panel/TiempoReal.tsx`, `src/datos/panel-movimientos.ts`, `scripts/probar-tiempo-real.ts`, `src/auth/cookie-sesion.ts`, `src/auth/cookie-sesion.test.ts`.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Componentes de un módulo y un script |
| Ambigüedad | 1 | Diseño con margen local |
| Novedad | 1 | Realtime de Supabase con `setAuth`, primer uso |
| Riesgo | 1 | Lectura; los botones llaman al endpoint protegido de S-118 |
| Verificabilidad | 1 | Script con salida comprobable y comprobación visual |
| Razonamiento | 1 | Depende de S-118 y S-119 |
| **Total** | **6** | Tabla: 4 a 7 → `sonnet`. Ningún criterio en 2 |

## Shadow

Ronda 1: suma corregida (antes decía 5). Adenda: `setAuth` antes de `subscribe` y prueba de que un segundo espacio no recibe eventos. Aplicado.
Aprobada en segunda ronda; corrección menor aplicada (extracción del `access_token` de la cookie en trozos y base64; DELETE sin RLS).

## Historial

—
