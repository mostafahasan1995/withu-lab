#!/usr/bin/env bash
# Front pointed at the CI backend: the apps' health routes and the main pages must render.
set -Eeuo pipefail
WEB=${WEB_URL:-http://localhost:3000}
ADMIN=${ADMIN_URL:-http://localhost:3001}
fail() { echo "E2E FAIL: $*" >&2; exit 1; }

check() { # check URL EXPECTED_STATUS [TEXT]
  local url=$1 want=$2 text=${3:-} got
  got=$(curl -sS -o /tmp/e2e-page -w '%{http_code}' "$url")
  echo "GET $url -> $got ($(wc -c < /tmp/e2e-page) bytes)"
  [ "$got" = "$want" ] || { head -c 1000 /tmp/e2e-page; fail "$url: expected $want"; }
  if [ -n "$text" ]; then grep -q "$text" /tmp/e2e-page || fail "$url: missing '$text'"; fi
}

check "$WEB/healthz" 200 '"ok"'
check "$ADMIN/healthz" 200 '"ok"'
for locale in ar en; do
  check "$WEB/$locale" 200 '<html'
  check "$WEB/$locale/stays" 200 '<html'
  check "$WEB/$locale/experiences" 200 '<html'
  check "$WEB/$locale/login" 200 '<html'
  check "$ADMIN/$locale/login" 200 '<html'
done
# Protected pages send a guest to the login page.
got=$(curl -sS -o /dev/null -w '%{http_code} %{redirect_url}' "$ADMIN/ar")
echo "GET $ADMIN/ar (guest) -> $got"
case "$got" in 30[0-9]*login*) ;; *) fail "admin home should redirect a guest to login" ;; esac
got=$(curl -sS -o /dev/null -w '%{http_code} %{redirect_url}' "$WEB/ar/business")
echo "GET $WEB/ar/business (guest) -> $got"
case "$got" in 30[0-9]*login*) ;; *) fail "business area should redirect a guest to login" ;; esac
got=$(curl -sS -o /dev/null -w '%{http_code} %{redirect_url}' "$WEB/ar/business/properties/new")
echo "GET $WEB/ar/business/properties/new (guest) -> $got"
case "$got" in 30[0-9]*login*) ;; *) fail "business properties should redirect a guest to login" ;; esac
# User dashboard routes added here (design A09 chat, A11 notifications): protected, so a guest is
# sent to the login page. This proves the new pages are wired into the running app.
for p in account/chat account/settings/notifications; do
  got=$(curl -sS -o /dev/null -w '%{http_code} %{redirect_url}' "$WEB/ar/$p")
  echo "GET $WEB/ar/$p (guest) -> $got"
  case "$got" in 30[0-9]*login*) ;; *) fail "$p should redirect a guest to login" ;; esac
done
echo "E2E OK"
