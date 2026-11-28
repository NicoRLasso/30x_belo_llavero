---
id: S-156
titulo: Índice de docs/, orden del repositorio, licencia y ficha de GitHub
estado: verificado-auto   # enlaces y frases comprobados; faltan la URL del pitch, la captura y la ficha de GitHub (aprobación del usuario)
agente: pitch
complejidad:
  alcance: 1
  ambiguedad: 1
  novedad: 0
  riesgo: 0
  verificabilidad: 1
  razonamiento: 1
  total: 4
modelo: sonnet   # la tabla da sonnet; además `pitch` tiene modelo fijo sonnet
estimado_min: 35
depende_de: [aprobación del usuario del texto de la ficha de GitHub (solo para el paso 4) y confirmación del titular de la licencia al aprobar la spec]
paso_demo: presentación (el repositorio que revisa el jurado)
---

## Objetivo

Que quien recorra `docs/` sepa qué hay y qué está vigente, sin archivos que distraigan, con licencia y con la ficha del repositorio en GitHub completa.

## Decidido (para no romper enlaces a última hora)

- **No se renombran ni se mueven specs.** Las de la idea descartada ("Llega": S-001 a S-015 e `ideas-plata-sin-fronteras.md`) y `docs/research/mycelium-key-findings.md` (reto no elegido) se quedan donde están; el índice las marca como históricas. Hay unas 29 referencias cruzadas a esos archivos; moverlos ahora cuesta más de lo que aporta.
- Los dos "01-" de `docs/specs/` (`01-plan-ejecucion.md` y `01-plan-lote-2.md`) se explican en el índice como plan del lote 1 y del lote 2; no se renombran.

## Trabajo del agente `pitch`

1. `docs/README.md` (≤ 60 líneas): qué hay en `specs/` (recorrido, concepto, planes por lote, specs vigentes S-101 en adelante, históricas S-001 a S-015 y `descartada`), `research/` (una línea por archivo, marcando los de otros retos), `proceso/` (cómo se trabaja: modelo, shadow, disparador), `demo/` (batería y capturas), `entrega/` (HackRadar y pitch), `pitch/` si existe, y `arquitectura.md` y `como-se-construyo.md` (S-155). Empieza con: "Lo vigente: `specs/00-recorrido-demo.md`."
2. `informe-noche.md` (decidido por el usuario): se mueve a `docs/proceso/informe-noche-28nov.md` como histórico, con un encabezado de una línea: "Histórico: estado del 28-nov en la mañana; lo vigente está en el README." El orquestador hace el `git mv` antes; el agente escribe el encabezado y actualiza las referencias (`docs/entrega/hackradar.md` línea ~83 la cita; también S-157).
3. `LICENSE` en la raíz con el texto estándar de la **licencia MIT** (decidido por el usuario), línea `Copyright (c) 2026 Nicolas R` (titular tomado de la configuración de git; el usuario lo confirma al aprobar esta spec; si da otro, se usa ese).
4. Texto propuesto para la ficha de GitHub (lo aprueba el usuario y lo aplica el orquestador):
   - Descripción (≤ 350 caracteres): "Prototipo de hackathon: comparte la plata con alguien de confianza sin entregarle la cuenta ni la tarjeta. Bot de Telegram, QR con formato Bre-B, reglas y aprobación del dueño. Datos simulados; no oficial de Belo."
   - Sitio: `https://30x-belo-llavero.vercel.app`.
   - Temas: `hackathon`, `telegram-bot`, `nextjs`, `typescript`, `supabase`, `qr-code`, `bre-b`, `claude-api`, `colombia`. Sin el tema `belo`, para no parecer un repositorio oficial.

## Trabajo del orquestador (comandos exactos)

```bash
git mv docs/informe-noche.md docs/proceso/informe-noche-28nov.md
# tras la aprobación del usuario del texto de la ficha:
gh repo edit NicoRLasso/30x_belo_llavero \
  --description "<texto aprobado>" \
  --homepage "https://30x-belo-llavero.vercel.app" \
  --add-topic hackathon,telegram-bot,nextjs,typescript,supabase,qr-code,bre-b,claude-api,colombia
gh repo view NicoRLasso/30x_belo_llavero --json description,homepageUrl,repositoryTopics
```

## Fuera de alcance

README raíz (S-155), mover o renombrar specs, código, `.claude/`.

## Criterios de aceptación

- [ ] `docs/README.md` existe, ≤ 60 líneas, y nombra cada carpeta de `docs/`.
- [ ] `docs/informe-noche.md` ya no existe; `docs/proceso/informe-noche-28nov.md` existe con el encabezado de histórico, y ningún enlace de `docs/` ni del README apunta a la ruta vieja.
- [ ] `LICENSE` existe con el texto MIT estándar y `Copyright (c) 2026 Nicolas R` (o el titular que confirme el usuario).
- [ ] `gh repo view` muestra la descripción, el sitio y los temas aprobados.
- [ ] El código no lee ningún archivo que se haya movido (`grep -rn "docs/" src scripts` solo devuelve `docs/demo/bateria-ultima.txt` y un comentario de `src/qr/brebe.ts`).

## Verificación

```bash
wc -l docs/README.md                                   # esperado: <= 60
for d in $(ls -d docs/*/ | xargs -n1 basename); do grep -q "$d" docs/README.md || echo "FALTA $d"; done   # esperado: nada
grep -rn "informe-noche" README.md docs/ | grep -v "informe-noche-28nov" | grep -v "^docs/specs/"   # esperado: nada (las specs pueden citar la ruta vieja en su historia)
test ! -e docs/informe-noche.md && head -1 docs/proceso/informe-noche-28nov.md
head -3 LICENSE    # esperado: "MIT License", línea vacía, "Copyright (c) 2026 Nicolas R"
gh repo view NicoRLasso/30x_belo_llavero --json description,homepageUrl,repositoryTopics
grep -rn "docs/" src scripts
```

## Archivos y contratos

Crear: `docs/README.md`, `LICENSE`. Tocar o mover: `docs/informe-noche.md` (según la decisión), `docs/entrega/hackradar.md` (la referencia).

## Complejidad (cuenta)

| Criterio | Puntaje | Motivo |
|----------|---------|--------|
| Alcance | 1 | Pocos documentos y una acción en GitHub |
| Ambigüedad | 1 | Estructura, licencia y destino del informe fijados; queda la redacción del índice |
| Novedad | 0 | `gh` ya en uso |
| Riesgo | 0 | Documentación |
| Verificabilidad | 1 | Búsquedas y `gh repo view` |
| Razonamiento | 1 | Depende de la aprobación de la ficha y de la confirmación del titular |
| **Total** | **4** | Tabla 4 a 7 → `sonnet`; coincide con el modelo fijo de `pitch` |

## Shadow

Pendiente.

## Historial

- 28-nov: tras las decisiones del usuario, licencia MIT (titular "Nicolas R", a confirmar al aprobar) e `informe-noche.md` movido a `docs/proceso/` como histórico. Se quitan las opciones (b) y (c).
