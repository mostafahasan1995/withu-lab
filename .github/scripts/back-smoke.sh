#!/usr/bin/env bash
# API smoke test against a running backend: health, swagger, OTP login (fixed code 0000), admin login.
# Usage: back-smoke.sh [base_url]   (default http://localhost:3000)
set -Eeuo pipefail

BASE="${1:-http://localhost:3000}"
API="$BASE/api/v1"
CODE="${OTP_FIXED_CODE:-0000}"
PHONE_ORDINARY="9665$(printf '%08d' $((RANDOM * RANDOM % 100000000)))"
PHONE_BUSINESS="05$(printf '%08d' $((RANDOM * RANDOM % 100000000)))"
fail() { echo "SMOKE FAIL: $*" >&2; exit 1; }

# call METHOD PATH [JSON] -> sets STATUS and BODY
call() {
  local method=$1 path=$2 data=${3:-} out
  local args=(-sS -o /tmp/smoke-body -w '%{http_code}' -X "$method" -H 'content-type: application/json' -H 'lang: en')
  [ -n "${TOKEN:-}" ] && args+=(-H "authorization: Bearer $TOKEN")
  [ -n "$data" ] && args+=(--data "$data")
  STATUS=$(curl "${args[@]}" "$path")
  BODY=$(cat /tmp/smoke-body)
  echo "$method ${path#"$BASE"} -> $STATUS $(echo "$BODY" | head -c 400)"
}
expect_status() { [ "$STATUS" = "$1" ] || fail "expected HTTP $1, got $STATUS"; }

echo "== health"
call GET "$BASE/health"; expect_status 200
# /health answers in the usual envelope: {success, message, data: {status, database, redis}}.
[ "$(echo "$BODY" | jq -r '.data.database // .database')" = up ] || fail "database not up"

echo "== swagger"
STATUS=$(curl -sS -o /tmp/swagger.json -w '%{http_code}' "$BASE/docs-json")
expect_status 200
echo "swagger paths: $(jq '.paths | length' /tmp/swagger.json)"

for actor in ordinaries business; do
  if [ "$actor" = ordinaries ]; then phone=$PHONE_ORDINARY; else phone=$PHONE_BUSINESS; fi
  echo "== $actor OTP login ($phone)"
  TOKEN=
  call POST "$API/$actor/login" "{\"phone\":\"$phone\",\"type_message\":\"sms\"}"
  expect_status 200
  [ "$(echo "$BODY" | jq -r .success)" = true ] || fail "$actor login: success is not true"

  call POST "$API/$actor/checkCode" "{\"phone\":\"$phone\",\"code\":\"1234\"}"
  [ "$CODE" = 1234 ] || expect_status 401

  call POST "$API/$actor/checkCode" "{\"phone\":\"$phone\",\"code\":\"$CODE\"}"
  expect_status 202
  [ "$(echo "$BODY" | jq -r .success)" = true ] || fail "$actor checkCode: success is not true"
  TOKEN=$(echo "$BODY" | jq -r '.data.access_token // empty')
  [ -n "$TOKEN" ] || fail "$actor checkCode: no access_token"
  echo "$actor token: ${#TOKEN} chars, type $(echo "$BODY" | jq -r .data.token_type)"

  call GET "$API/$actor/info_token"
  expect_status 200
  TOKEN=
done

if [ -n "${SEED_ADMIN_EMAIL:-}" ]; then
  echo "== admin login (seeded admin)"
  call POST "$API/admin/login" "{\"email\":\"$SEED_ADMIN_EMAIL\",\"password\":\"$SEED_ADMIN_PASSWORD\"}"
  expect_status 200
  [ -n "$(echo "$BODY" | jq -r '.data.access_token // .data.token // empty')" ] || fail "admin login: no token"
fi

echo "SMOKE OK"
