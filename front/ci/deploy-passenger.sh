#!/usr/bin/env bash
set -Eeuo pipefail

# Passenger (cPanel) deploy for one Next.js app in this monorepo.
# Required env (set per app in ci/<app>.yml): APP_DIR, DOCROOT, DOMAIN
# Optional: NODE_BIN (defaults to CloudLinux alt-nodejs24).
#
# Runs as the shell-runner user (gitlab-runner). It writes the built app into the
# cPanel docroot, so that docroot must grant the runner user ACL rwx, e.g. (as root):
#   setfacl -R -m u:gitlab-runner:rwx -m d:u:gitlab-runner:rwx "$DOCROOT"
#   setfacl    -m m::rwx            -m d:m::rwx               "$DOCROOT"
# Passenger then runs the app as the docroot owner (withu). No PM2, port or proxy needed.

: "${APP_DIR:?APP_DIR is required}"
: "${DOCROOT:?DOCROOT is required}"
: "${DOMAIN:?DOMAIN is required}"
NODE_BIN="${NODE_BIN:-/opt/alt/alt-nodejs24/root/usr/bin}"
export PATH="$NODE_BIN:$PATH"

APP_PATH="$CI_PROJECT_DIR/$APP_DIR"
SA="$APP_PATH/.next/standalone"

if [ ! -d "$SA" ]; then
  echo "ERROR: standalone output not found at $SA" >&2
  echo "       (app must set output:'standalone' and the build must have run)" >&2
  exit 1
fi

# Next standalone omits static assets and public/ by design; copy them into the bundle.
mkdir -p "$SA/$APP_DIR/.next"
rm -rf "$SA/$APP_DIR/.next/static"
cp -r "$APP_PATH/.next/static" "$SA/$APP_DIR/.next/static"
if [ -d "$APP_PATH/public" ]; then
  rm -rf "$SA/$APP_DIR/public"
  cp -r "$APP_PATH/public" "$SA/$APP_DIR/public"
fi

# Passenger entry file (served by Apache/LiteSpeed as the docroot owner).
cat > "$SA/.htaccess" <<EOF
# DO NOT REMOVE. CLOUDLINUX PASSENGER CONFIGURATION BEGIN
PassengerAppRoot "$DOCROOT"
PassengerBaseURI "/"
PassengerNodejs "$NODE_BIN/node"
PassengerAppType node
PassengerStartupFile $APP_DIR/server.js
# DO NOT REMOVE. CLOUDLINUX PASSENGER CONFIGURATION END
EOF

# Publish into the docroot. Preserve server-managed env files and the restart dir.
# --omit-link-times: the runner may not set times on symlinks it does not own (the pnpm
# node_modules links), which made rsync exit 23 and stopped the restart below.
rsync -rlt --delete --omit-dir-times --omit-link-times --no-perms --no-owner --no-group \
  --exclude=tmp/ --exclude=.env --exclude=.env.* \
  "$SA/" "$DOCROOT/"

# Restart the Passenger app.
mkdir -p "$DOCROOT/tmp"
touch "$DOCROOT/tmp/restart.txt"

# Health check.
echo "Checking https://$DOMAIN/ ..."
curl -skL --fail --retry 15 --retry-delay 4 --retry-connrefused --max-time 40 -o /dev/null "https://$DOMAIN/"
echo "OK: https://$DOMAIN/ responded"
