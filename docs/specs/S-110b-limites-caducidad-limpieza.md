---
id: S-110b
titulo: Límites de creación de espacios, caducidad a 72 h y limpieza perezosa
estado: verificado-auto   # falta: 21 peticiones y falsificación de cabeceras contra producción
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
estimado_min: 35
depende_de: [S-110a, S-107]
paso_demo: entrada (la URL pública aguanta a varios jurados y no se puede abusar de ella)
---

## Objetivo

Que la URL pública de la demo no se pueda usar para crear espacios sin límite: tope de 20 por IP por hora y de 300 por día en total, caducidad de cada espacio a las 72 h y limpieza de los vencidos sin cron. Es condición para el primer envío (`01-plan-ejecucion.md` §3).

## Fuera de alcance

Captcha y cron (descartados por la adenda del shadow). Límites del bot y de la IA (S-112, S-124).

## Comportamiento (`src/espacios/limites.ts`, enganchado en `antesDeCrear` de S-110a)

1. `ip` = primer valor de `x-forwarded-for` (o `x-real-ip`); `ip_hash` = SHA-256 de `IP_HASH_SALT + ip`, en hexadecimal. La IP en claro no se guarda ni se registra. Sin `IP_HASH_SALT` → error de configuración (no se crea nada).
2. Si hay **20 o más** espacios con ese `ip_hash` creados en la última hora → `LIMITE_IP` (20 y no 5, para que varios jurados en el mismo wifi del evento puedan probar; recomendación del shadow, pendiente de confirmación del usuario).
3. Si hay **300 o más** espacios creados desde las 00:00 de hoy (hora de Colombia) → `LIMITE_DIA`.
4. Limpieza perezosa: hasta **20** espacios con `expira_en < now()` cuyo usuario sea anónimo (`is_anonymous` en `auth.users`, consultado con el cliente admin) → `auth.admin.deleteUser(id)` (la cascada de S-103 borra todo). Nunca borra un usuario no anónimo. Un error de limpieza no impide crear el espacio (se registra y sigue).
5. Se crea el espacio (S-110a) con `expira_en = now() + 72 h` y el `ip_hash`.

Respuestas: `POST /api/espacios` → 429 con `{ ok: false, motivo: 'LIMITE_IP' | 'LIMITE_DIA' }`. La Server Action `probar()` redirige a `/?lleno=1`; con `lleno=1` la página de entrada (S-128) muestra solo el video y "Hoy ya se crearon muchos espacios de prueba; mira el recorrido en video."
Espacio vencido con la sesión aún en el navegador → `exigirDueno()` lo trata como inexistente y el panel lleva a `/` con "Tu espacio de prueba venció. Toca Probar para crear otro."

## Criterios de aceptación

### Automático (verificador)

- [ ] Tests con reloj y cliente simulados: 20 creaciones desde la misma IP en una hora → la 21 da `LIMITE_IP`; desde otra IP pasa; con 300 creados hoy → `LIMITE_DIA`; a las 00:00 de Colombia se reinicia el conteo diario.
- [ ] Test: la limpieza borra como máximo 20, solo vencidos y solo anónimos (un usuario no anónimo vencido sigue).
- [ ] Test: el `ip_hash` cambia si cambia la sal y no contiene la IP.
- [ ] Contra el despliegue, con la base limpia de espacios de prueba: 21 `POST /api/espacios` seguidos desde la misma máquina → los 20 primeros 200 y el 21 responde 429 `LIMITE_IP`. Esta prueba corre **la última de G4** y después el orquestador limpia los espacios (`01-plan-ejecucion.md` §2.3).
- [ ] `grep` de la IP de prueba en `espacios` y en `auditoria` → nada.
- [ ] `pnpm check` en verde.

### Humano (usuario, Hito 1)

- Ninguno (el 429 se comprueba por HTTP).

## Verificación

```bash
pnpm test -- src/espacios     # esperado: todos pasan
for i in $(seq 1 21); do curl -s -o /dev/null -w "%{http_code}\n" -X POST "$APP_URL/api/espacios"; done | sort | uniq -c   # esperado: 20 veces 200 y 1 vez 429
pnpm check; echo "exit=$?"
```

(Antes y después de esta prueba, el orquestador corre el comando de limpieza de `01-plan-ejecucion.md` §2.3.)
`revisor-seguridad` obligatorio (regla 2), en el lote de su grupo: hash de IP, límites y que la limpieza no pueda borrar usuarios no anónimos.

## Archivos y contratos

Crear: `src/espacios/limites.ts`, `src/espacios/limpieza.ts`, `src/espacios/limites.test.ts`. Tocar: `src/espacios/crear.ts` (solo el gancho), `src/app/api/espacios/route.ts` (respuesta 429), `src/app/acciones-entrada.ts` (redirección `lleno`).
Variable: `IP_HASH_SALT` (ya en `.env.example` de S-101).

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Un módulo y tres enganches |
| Ambigüedad | 1 | Textos y detalles de la limpieza |
| Novedad | 0 | Patrones de S-110a |
| Riesgo | 2 | Protección contra abuso y borrado de usuarios |
| Verificabilidad | 1 | Tests y curl |
| Razonamiento | 2 | Ventanas de tiempo, conteos y limpieza con estado |
| **Total** | **7** | Tabla: 4 a 7 → `sonnet`. Regla 1 → mínimo `sonnet`: se cumple. Regla 2 → `revisor-seguridad`. Regla 3 no aplica |

## Shadow

Adenda: límites, sal en el hash, 72 h, limpieza perezosa de hasta 20 anónimos, sin cron ni captcha. Aplicado.
Aprobada en segunda ronda; corrección menor aplicada (20 por IP por hora en lugar de 5; prueba con 21 peticiones al final de G4).

## Historial

—
