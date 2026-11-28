#!/usr/bin/env bash
# Hook de parada de Claude Code: corre `pnpm check` si el proyecto ya lo define.
# Sin package.json o sin script `check`, no hace nada.
# Si falla, bloquea la parada una sola vez (stop_hook_active evita el bucle).

set -u
cd "$(dirname "$0")/.." || exit 0

entrada="$(cat 2>/dev/null || true)"
if printf '%s' "$entrada" | jq -e '.stop_hook_active == true' >/dev/null 2>&1; then
  exit 0
fi

[ -f package.json ] || exit 0
jq -e '.scripts.check' package.json >/dev/null 2>&1 || exit 0
command -v pnpm >/dev/null 2>&1 || exit 0

if salida="$(pnpm -s run check 2>&1)"; then
  exit 0
fi

resumen="$(printf '%s' "$salida" | tail -n 40)"
jq -n --arg r "pnpm check falló. Corrige esto antes de terminar:

$resumen" '{decision: "block", reason: $r}'
exit 0
