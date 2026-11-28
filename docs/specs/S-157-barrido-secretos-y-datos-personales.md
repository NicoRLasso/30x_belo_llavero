---
id: S-157
titulo: Barrido de secretos y datos personales en el repositorio público (árbol e historial), en dos pasadas
estado: aprobada
agente: revisor-seguridad
complejidad:
  alcance: 0
  ambiguedad: 0
  novedad: 0
  riesgo: 2
  verificabilidad: 1
  razonamiento: 0
  total: 3
modelo: sonnet   # la tabla da haiku (total 3), pero la regla 1 (riesgo en 2) exige mínimo sonnet; además `revisor-seguridad` tiene modelo fijo sonnet
estimado_min: 40   # pasada 1: 25; pasada 2: 15
depende_de: [pasada 1: ninguna; pasada 2: todo el lote en main (capturas, mp4, voz-segmentos.json, docs de entrega), justo antes del último push]
paso_demo: presentación (repositorio público revisado por el jurado)
---

## Objetivo

Confirmar, antes de que el jurado mire el repositorio, que ni el árbol actual ni el historial de git tienen secretos, y que no hay datos personales reales (correos, teléfonos, identificadores de chat de Telegram de personas reales, nombres reales fuera de los autores del commit).

Se hace **dos veces**:

- **Pasada 1 (ya, oleada 1):** sobre `main` de hoy.
- **Pasada 2 (justo antes del último push):** cuando ya existen las capturas de `docs/demo/capturas/`, `public/video/como-funciona.mp4` (si entró), `docs/pitch/voz-segmentos.json`, `docs/pitch/` y los documentos de `docs/entrega/`. Ningún push posterior sin repetirla.

## Fuera de alcance

Reescribir el historial (si aparece un secreto en el historial, la salida es **rotarlo**, y eso lo hace el usuario). Cambiar código. Revisar Vercel o Supabase. El mp4 del pitch (no va al repo; lo revisa S-165).

## Qué busca

- Llaves y tokens: `sk-ant-`, `sb_secret_`, `sb_publishable_` con valor, `eyJ` (JWT), tokens de bot con forma `[0-9]{8,10}:[A-Za-z0-9_-]{35}`, clave de ElevenLabs `sk_[0-9a-f]{40,}`, `postgres://` y `postgresql://` con contraseña, `TELEGRAM_WEBHOOK_SECRET=`, `TAREAS_SECRET=`, `IP_HASH_SALT=`, `ELEVENLABS_API_KEY=` con valor.
- `.env*` versionados distintos de `.env.example`; `.env.example` sin valores.
- Datos personales: correos (`@` con dominio), teléfonos colombianos o de EE. UU., `chat_id` numéricos reales en `docs/`, `scripts/`, `supabase/` y pruebas; capturas de `docs/demo/capturas/` (si ya existen) con datos que no sean de ejemplo.
- El informe de la noche (`docs/informe-noche.md`, o `docs/proceso/informe-noche-28nov.md` si S-156 ya lo movió): menciona que la cadena de conexión de la base apareció en registros locales. Confirmar que el valor no está en el repo y recordar al usuario que rote la contraseña (pendiente del usuario en el plan).
- **Solo pasada 2:** ningún `.mov` ni nada de `.media/` versionado; `.media/` ignorado; cada imagen de `docs/demo/capturas/` y un fotograma cada 2 s de `public/video/como-funciona.mp4` revisados a mano (sin chats ajenos, contactos, notificaciones, barra de menús, avatar de Chrome, número de teléfono).

## Criterios de aceptación

- [ ] Informe de cada pasada con cada patrón, el comando usado y el resultado (archivo y línea, o "sin coincidencias").
- [ ] Árbol: sin secretos. Historial (`git log -p --all`): sin secretos, o la lista exacta de lo que hay que rotar.
- [ ] Sin datos personales reales; los nombres de la demo son ficticios.
- [ ] Pasada 2: sin `.mov` ni `.media/` versionados; capturas y fotogramas del mp4 revisados.
- [ ] Veredicto APROBADO, o RECHAZADO con la lista de rotaciones y limpiezas necesarias, por pasada.

## Verificación

```bash
git ls-files | grep -E '(^|/)\.env' | grep -v '\.env\.example$'; echo "env=$?"    # esperado: env=1
git grep -n -I -E 'sk-ant-[A-Za-z0-9_-]{10,}|sb_secret_[A-Za-z0-9]{10,}|eyJ[A-Za-z0-9_-]{20,}\.|[0-9]{8,10}:[A-Za-z0-9_-]{35}|sk_[0-9a-f]{40,}|ELEVENLABS_API_KEY=.+|postgres(ql)?://[^ ]+:[^ @]+@' ; echo "arbol=$?"   # esperado: arbol=1, o solo líneas de docs/specs/ que citan el patrón (revisar a mano)
git log -p --all | grep -n -E 'sk-ant-[A-Za-z0-9_-]{10,}|sb_secret_[A-Za-z0-9]{10,}|[0-9]{8,10}:[A-Za-z0-9_-]{35}|sk_[0-9a-f]{40,}|ELEVENLABS_API_KEY=.+|postgres(ql)?://[^ ]+:[^ @]+@' | head; echo "historial=$?"   # esperado: sin líneas
git grep -n -I -E '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}' -- ':!node_modules' ':!pnpm-lock.yaml' | head -50   # revisar a mano
grep -E '=.+' .env.example; echo "ejemplo=$?"   # esperado: ejemplo=1
# solo pasada 2:
git ls-files | grep -E '\.mov$|^\.media/'; echo "media=$?"   # esperado: media=1
git check-ignore .media/x                                     # esperado: la ruta
mkdir -p "$TMPDIR/s157" && ffmpeg -v error -i public/video/como-funciona.mp4 -vf fps=0.5 "$TMPDIR/s157/f-%03d.png"   # si existe; revisar cada fotograma
```

## Archivos y contratos

Ninguno (solo lectura). El informe va en el veredicto, no en un archivo.

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 0 | Solo lectura |
| Ambigüedad | 0 | Patrones fijados |
| Novedad | 0 | — |
| Riesgo | 2 | Secretos |
| Verificabilidad | 1 | Comandos más revisión a mano de coincidencias |
| Razonamiento | 0 | Independiente |
| **Total** | **3** | Tabla 0 a 3 → `haiku`; **regla 1** (riesgo en 2) → mínimo `sonnet`. La regla 2 se cumple: el propio agente es `revisor-seguridad` |

## Shadow

Pendiente.

## Historial

- 28-nov: tras el shadow, patrón de la clave de ElevenLabs y `ELEVENLABS_API_KEY=` con valor; dos pasadas (ahora y justo antes del último push).
