#!/usr/bin/env bash
# S-106: concurrencia de belo_ejecutar_pago y permiso por RPC, contra la base real.
#
# A diferencia de pago-atomico.sql, aquí los datos se confirman (hacen falta
# varias conexiones a la vez). Crea un usuario anónimo propio por la API de
# Auth, le cuelga un espacio de prueba y al terminar borra SOLO ese usuario
# (la cascada borra su espacio). Nunca borra nada más.
#
# Uso (con el entorno ya cargado: set -a; . ./.env.local; set +a):
#   bash supabase/pruebas/pago-concurrente.sh
# Imprime "OK <caso>" por caso; sale con 1 si alguno falla.
set -euo pipefail

: "${SUPABASE_DB_URL:?falta SUPABASE_DB_URL}"
: "${NEXT_PUBLIC_SUPABASE_URL:?falta NEXT_PUBLIC_SUPABASE_URL}"
: "${NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:?falta NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY}"
: "${SUPABASE_SECRET_KEY:?falta SUPABASE_SECRET_KEY}"

N=20
TMP="$(mktemp -d)"
umask 077
# La llave secreta va en un archivo de cabeceras (modo 600), no en la línea de
# comandos: así no aparece en la lista de procesos.
printf 'apikey: %s\n' "$SUPABASE_SECRET_KEY" >"$TMP/cabecera-servidor"
DUENO=""
FALLOS=0

ocultar() { sed -E 's#postgres(ql)?://[^ ]+#[oculto]#g; s#eyJ[A-Za-z0-9_.-]+#[jwt]#g; s#sb_[a-z]+_[A-Za-z0-9_-]+#[llave]#g; s#[A-Za-z0-9.-]+\.supabase\.(com|co)#[host]#g; s#\([0-9.]+\)#[ip]#g'; }
q() { psql "$SUPABASE_DB_URL" -X -q -At -v ON_ERROR_STOP=1 "$@" 2> >(ocultar >&2); }

limpiar() {
  if [[ -n "$DUENO" ]]; then
    q -c "delete from auth.users where id = '$DUENO'" >/dev/null || echo "AVISO no se pudo borrar el usuario de prueba"
  fi
  rm -rf "$TMP"
}
trap limpiar EXIT

otras() { # salidas que no son ni éxito ni el rechazo esperado, sin datos sensibles
  cat "$@" | grep -v -E '^(true|false)$|INTENTO_INVALIDO|COTIZACION_USADA' | ocultar | sort | uniq -c | sed 's/^/    otra salida: /' || true
}

caso() { # caso <condición 0|1> <nombre>
  if [[ "$1" == "1" ]]; then echo "OK $2"; else echo "FALLO $2"; FALLOS=$((FALLOS + 1)); fi
}

# 1. Usuario anónimo propio (también da un JWT authenticated para la prueba RPC).
curl -sS -X POST "$NEXT_PUBLIC_SUPABASE_URL/auth/v1/signup" \
  -H "apikey: $NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY" -H "content-type: application/json" \
  -d '{}' -o "$TMP/signup.json" 2> >(ocultar >&2)
DUENO="$(jq -r '.user.id // empty' "$TMP/signup.json")"
TOKEN="$(jq -r '.access_token // empty' "$TMP/signup.json")"
rm -f "$TMP/signup.json"
[[ -n "$DUENO" && -n "$TOKEN" ]] || { echo "FALLO no se pudo crear la sesión anónima"; exit 1; }

# 2. Espacio, saldo de 200 USDC, llave activa y dos intentos con su swap.
read -r LLAVE INT_A SWAP_A INT_B SWAP_B < <(q -F ' ' <<SQL
insert into public.espacios (dueno_id, expira_en) values ('$DUENO', now() + interval '1 hour');
insert into public.duenos (id, nombre, ciudad, pais) values ('$DUENO', 'Prueba S-106 concurrencia', 'Miami', 'US');
insert into public.belo_saldos (dueno_id, moneda, monto_micro) values ('$DUENO', 'USDC', 200000000);
with l as (
  insert into public.llaves (dueno_id, nombre, relacion, ciudad, estado, cupo_cop, tope_pago_cop, categorias, max_pagos_dia)
  values ('$DUENO', 'Llave concurrencia', 'mamá', 'Medellín', 'activa', 800000, 100000, array['mercado'], 50)
  returning id
), s as (
  insert into public.belo_swaps (dueno_id, llave_id, monto_cop, usdc_micro, tasa_referencia, tasa_aplicada, spread, fuente_tasa, vence_en)
  select '$DUENO', l.id, 35000, 9736882, 3630.89, 3594.58, 0.01, 'TRM fija de prueba', now() + interval '10 minutes'
  from l, generate_series(1, 2)
  returning id, llave_id
), sn as (
  select id, llave_id, row_number() over (order by id) as n from s
), i as (
  insert into public.intentos_pago (dueno_id, llave_id, qr, comercio_llave, comercio_nombre, comercio_ciudad, mcc, categoria, monto_cop, decision, swap_id)
  select '$DUENO', llave_id, '{}'::jsonb, '@tienda', 'TIENDA PRUEBA', 'MEDELLIN', '5411', 'mercado', 35000, '{"tipo":"permitido"}'::jsonb, id
  from sn
  returning id, swap_id
)
select (select id from l),
       (select i.id from i join sn on sn.id = i.swap_id where sn.n = 1),
       (select i.swap_id from i join sn on sn.id = i.swap_id where sn.n = 1),
       (select i.id from i join sn on sn.id = i.swap_id where sn.n = 2),
       (select i.swap_id from i join sn on sn.id = i.swap_id where sn.n = 2);
SQL
)
[[ -n "${SWAP_B:-}" ]] || { echo "FALLO no se crearon los datos de prueba"; exit 1; }

movs() { q -c "select count(*) from public.movimientos where intento_id = '$1'"; }
saldo() { q -c "select monto_micro from public.belo_saldos where dueno_id = '$DUENO' and moneda = 'USDC'"; }

# 3. Un usuario authenticated no puede ejecutar la función por RPC.
HTTP="$(curl -sS -o "$TMP/rpc.json" -w '%{http_code}' -X POST \
  "$NEXT_PUBLIC_SUPABASE_URL/rest/v1/rpc/belo_ejecutar_pago" \
  -H "apikey: $NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY" -H "authorization: Bearer $TOKEN" \
  -H "content-type: application/json" \
  -d "{\"p_intento\":\"$INT_A\",\"p_swap\":\"$SWAP_A\",\"p_clave\":\"k-rpc\"}" 2> >(ocultar >&2))"
CODIGO="$(jq -r '.code // empty' "$TMP/rpc.json")"
echo "  rpc authenticated: http=$HTTP code=$CODIGO"
caso "$([[ "$HTTP" =~ ^40[13]$ && "$CODIGO" == "42501" && "$(movs "$INT_A")" == "0" ]] && echo 1 || echo 0)" \
  "authenticated no ejecuta belo_ejecutar_pago por RPC"

# Lo mismo con la llave publicable sola (rol anon).
HTTP="$(curl -sS -o "$TMP/rpc.json" -w '%{http_code}' -X POST \
  "$NEXT_PUBLIC_SUPABASE_URL/rest/v1/rpc/belo_ejecutar_pago" \
  -H "apikey: $NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY" -H "content-type: application/json" \
  -d "{\"p_intento\":\"$INT_A\",\"p_swap\":\"$SWAP_A\",\"p_clave\":\"k-rpc\"}" 2> >(ocultar >&2))"
CODIGO="$(jq -r '.code // empty' "$TMP/rpc.json")"
echo "  rpc anon: http=$HTTP code=$CODIGO"
caso "$([[ "$HTTP" =~ ^40[13]$ && "$CODIGO" == "42501" && "$(movs "$INT_A")" == "0" ]] && echo 1 || echo 0)" \
  "anon no ejecuta belo_ejecutar_pago por RPC"
TOKEN=""

# Llamada como la hace el servidor: RPC de PostgREST con la llave secreta
# (service_role). Imprime "true"/"false" (repetido) o el mensaje de error.
rpc_servidor() {
  curl -sS -X POST "$NEXT_PUBLIC_SUPABASE_URL/rest/v1/rpc/belo_ejecutar_pago" \
    -H @"$TMP/cabecera-servidor" -H "content-type: application/json" \
    -d "{\"p_intento\":\"$1\",\"p_swap\":\"$2\",\"p_clave\":\"$3\"}" 2>&1 \
    | jq -r 'if type == "object" and has("repetido") then (.repetido | tostring) else (.message // "error") end' 2>&1 \
    || echo "error de red"
}

# 4. 20 ejecuciones concurrentes con la MISMA clave sobre el intento A.
SALDO0="$(saldo)"
for k in $(seq 1 "$N"); do
  rpc_servidor "$INT_A" "$SWAP_A" "k-misma" >"$TMP/a.$k" &
done
wait
NUEVOS="$(cat "$TMP"/a.* | grep -c '^false$' || true)"
REPETIDOS="$(cat "$TMP"/a.* | grep -c '^true$' || true)"
echo "  misma clave: nuevos=$NUEVOS repetidos=$REPETIDOS"
otras "$TMP"/a.*
caso "$([[ "$NUEVOS" == "1" && "$REPETIDOS" == "$((N - 1))" && "$(movs "$INT_A")" == "1" && "$(saldo)" == "$((SALDO0 - 9736882))" ]] && echo 1 || echo 0)" \
  "20 concurrentes con la misma clave: un solo descuento"

# 5. 20 ejecuciones concurrentes con claves DISTINTAS sobre el mismo swap (intento B).
SALDO0="$(saldo)"
for k in $(seq 1 "$N"); do
  rpc_servidor "$INT_B" "$SWAP_B" "k-distinta-$k" >"$TMP/b.$k" &
done
wait
NUEVOS="$(cat "$TMP"/b.* | grep -c '^false$' || true)"
RECHAZOS="$(cat "$TMP"/b.* | grep -c -E 'INTENTO_INVALIDO|COTIZACION_USADA' || true)"
echo "  claves distintas: pagos=$NUEVOS rechazos=$RECHAZOS"
otras "$TMP"/b.*
caso "$([[ "$NUEVOS" == "1" && "$RECHAZOS" == "$((N - 1))" && "$(movs "$INT_B")" == "1" && "$(saldo)" == "$((SALDO0 - 9736882))" ]] && echo 1 || echo 0)" \
  "20 concurrentes con claves distintas sobre el mismo swap: un solo pago"

# 6. Saldos y movimientos cuadran.
CUADRA="$(q <<SQL
select (s.monto_micro = 200000000 - coalesce((select sum(usdc_micro) from public.movimientos where dueno_id = '$DUENO'), 0))
   and (select count(*) from public.movimientos where dueno_id = '$DUENO') = 2
   and (select count(*) from public.belo_pagos where dueno_id = '$DUENO') = 2
   and (select count(*) from public.belo_swaps where dueno_id = '$DUENO' and estado = 'usado') = 2
from public.belo_saldos s where s.dueno_id = '$DUENO' and s.moneda = 'USDC';
SQL
)"
caso "$([[ "$CUADRA" == "t" ]] && echo 1 || echo 0)" "saldos y movimientos cuadran"

# 7. Limpieza: solo el usuario de prueba (cascada) y comprobación.
q -c "delete from auth.users where id = '$DUENO'" >/dev/null
RESTO="$(q -c "select (select count(*) from public.espacios where dueno_id = '$DUENO') + (select count(*) from public.movimientos where dueno_id = '$DUENO')")"
DUENO=""
caso "$([[ "$RESTO" == "0" ]] && echo 1 || echo 0)" "datos de prueba borrados"

exit $((FALLOS > 0 ? 1 : 0))
