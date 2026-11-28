---
id: S-119
titulo: Panel del dueño - estructura de billetera, saldo, llaves y reinicio, por espacio
estado: verificado-auto   # falta: prueba humana a 640 px y botón de reinicio en navegador (Hito 1)
agente: constructor-web
complejidad:
  alcance: 1
  ambiguedad: 1
  novedad: 0
  riesgo: 1
  verificabilidad: 1
  razonamiento: 1
  total: 5
modelo: sonnet
estimado_min: 45
depende_de: [S-106, S-107, S-110a]
paso_demo: 1 (y el marco de los pasos 2, 4, 5 y 6)
---

## Objetivo

La pantalla principal del espacio del visitante, con aspecto de billetera móvil y pensada para proyectarse junto a Telegram: saldo de Camilo en dólares digitales, su depósito ACH, la lista de llaves con su estado y gasto, y el botón para reiniciar el espacio. Deja los huecos donde S-120, S-121 y S-122 ponen "Pruébalo tú", movimientos, bandeja y tarjeta.

## Fuera de alcance

Reglas, congelar, invitar y el contenido de "Pruébalo tú" (S-120); movimientos, bandeja y tiempo real (S-121); tarjeta (S-122); página de entrada (S-128).

## Diseño

- Columna central de 420 a 480 px (se lee en media pantalla de un proyector), fondo claro, tarjetas redondeadas, cifras grandes.
- Encabezado: "Belo Llavero" y la etiqueta visible **"Prototipo · datos simulados · no oficial de Belo"**. Sin logotipo oficial de Belo (decisión del usuario).
- Tarjeta de saldo: "Tus dólares digitales" · cerca de 1.121 USDC (el valor exacto sale de la siembra) · "Depósito por ACH · 1.250 USDC · 3 nov (simulado)".
- "Tus llaves": nombre y relación ("Gloria · Mamá · Pereira"), chip de estado (Invitada, Activa, Congelada), barra "$372.000 de $800.000 este mes" y, si hay `nota_estado`, en gris ("Cambió de celular: Camilo la vuelve a invitar"). Enlace a `/panel/llaves/[id]` (S-120).
- Pie: **Reiniciar demo** con casilla "Mantener vinculado el chat de Gloria" → `POST /api/demo/reiniciar` (S-107) → recarga; `confirm()` antes. Texto pequeño: "Tu espacio de prueba vence el <fecha y hora>" (de `espacios.expira_en`).
- Huecos con `id` estable y componentes vacíos (`return null`) que crea este ticket para que cada uno lo edite otro: `<section id="pruebalo">` → `src/componentes/panel/PruebaloTu.tsx` (S-120); `<section id="bandeja">` → `Bandeja.tsx` y `<section id="movimientos">` → `Movimientos.tsx` (S-121); `<section id="comparativa">` → `TarjetaRemesa.tsx` (S-122).

## Datos

Server Component. `exigirDueno()` (S-110a); lectura con `crearClienteSesion()` **por RLS**: `belo_saldos`, `belo_depositos`, `llaves`, `espacios` y el gasto del periodo por llave (consulta o vista de solo lectura; si hace falta vista, `supabase/migrations/20261128000500_vistas_panel.sql` con `security_invoker = true`, aplicada por el orquestador). Formatos con `src/dominio/dinero.ts`. Espacio vencido o inexistente → redirige a `/` con el mensaje de S-110b.

## Criterios de aceptación

### Automático (verificador)

- [ ] `curl -b "$COOKIE_JAR" $APP_URL/panel` (espacio recién creado) contiene "Prototipo · datos simulados · no oficial de Belo", "$372.000 de $800.000", los tres nombres de llave y "Cambió de celular".
- [ ] Sin cookie → redirección a `/`.
- [ ] `grep` de `datos/admin` o `SUPABASE_SECRET_KEY` en `src/app/panel` y `src/componentes` → nada.
- [ ] Los cuatro componentes vacíos existen y la página los importa.
- [ ] `pnpm check` en verde.

### Humano (usuario, Hito 1)

- A 1280×720 con la ventana a la mitad (640 px), sin barra horizontal y con cifras legibles.
- "Reiniciar demo" vuelve al estado inicial.

## Verificación

```bash
curl -s -b "$COOKIE_JAR" "$APP_URL/panel" | grep -c -E "no oficial de Belo|372\.000 de \\\$800\.000|Cambió de celular"   # esperado: 3 o más
curl -s -o /dev/null -w "%{http_code}\n" "$APP_URL/panel"                                  # esperado: 307 (o 302/303)
grep -rn "datos/admin\|SUPABASE_SECRET_KEY" src/app/panel src/componentes ; echo "exit=$?"   # esperado: exit=1
pnpm check; echo "exit=$?"
```

## Archivos y contratos

Crear: `src/app/panel/layout.tsx`, `src/componentes/panel/{Encabezado,TarjetaSaldo,ListaLlaves,BotonReinicio,PruebaloTu,Bandeja,Movimientos,TarjetaRemesa}.tsx`, `src/datos/panel.ts`, opcional la migración de vista. Tocar: `src/app/panel/page.tsx` (reemplaza el provisional de S-110a), `src/app/globals.css`.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Una página y sus componentes |
| Ambigüedad | 1 | Diseño visual con guía, margen local |
| Novedad | 0 | Next y Tailwind ya en uso |
| Riesgo | 1 | Muestra datos del espacio por RLS; el reinicio está protegido por S-107 |
| Verificabilidad | 1 | curl con contenido y una comprobación visual |
| Razonamiento | 1 | Depende de S-106, S-107 y S-110a |
| **Total** | **5** | Tabla: 4 a 7 → `sonnet`. Ningún criterio en 2 |

## Shadow

Ronda 1: criterios humanos separados (C5). Marca decidida por el usuario. Aplicado.

## Historial

—
