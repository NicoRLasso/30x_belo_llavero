# Skills de terceros

Copiadas a mano el 27 de noviembre de 2026 desde el repositorio del proveedor, tras revisar hooks, scripts y permisos. No se instaló ningún plugin ni se ejecutó `npx`. Licencias en `_licencias/`.

| Skill | Origen | Commit | Licencia |
|-------|--------|--------|----------|
| `supabase`, `supabase-postgres-best-practices` | github.com/supabase/agent-skills | `c9be0e9` | MIT |
| `react-best-practices`, `web-design-guidelines`, `composition-patterns` | github.com/vercel-labs/agent-skills | `5a37a63` | MIT (según su README) |
| `systematic-debugging` | github.com/obra/superpowers | `22f0b46` | MIT |

## Excluidas a propósito

- **Plugin completo de superpowers:** instala un hook de inicio de sesión que obliga a usar sus skills antes de cualquier respuesta, y sus skills de specs, planes y verificación compiten con `project-manager`, `idea-a-spec`, `verificador` y `publicar`.
- **`deploy-to-vercel`:** si la CLI no tiene sesión, despliega el código a un proyecto anónimo y público.
- **`vercel-cli-with-tokens`:** lee el `.env` del proyecto.
- **`vercel-optimize`, `react-native-skills`, `react-view-transitions`, `writing-guidelines`:** no aportan en 48 horas.

## Añadir cuando se conozca el reto

Expo (`expo/skills`), Tether WDK (`tetherto/wdk-agent-skills`) o Circle (`circlefin/skills`), con la misma revisión previa.
