#!/bin/sh
set -e
# Proves by build, file checks and backend tests: BE-028, BE-012, BE-006, PKG-059, BE-031
cd "$(dirname "$0")/../.."
backend=../business-cockpit-backend
config=$backend/application/src/main/resources/config

echo "== BE-028 application.yaml: languages, default locale, mail"
grep -q 'languages: en,de,fr,es' "$config/application.yaml"
grep -q 'default-locale: en' "$config/application.yaml"
grep -q 'smtp:' "$config/application.yaml"
grep -q 'enabled: true' "$config/application.yaml"
grep -q 'host: ${MAIL_HOST}' "$config/application.yaml"
grep -q 'uri: ${MONGODB_URI}' "$config/application.yaml"

echo "== BE-012 docker-compose.yaml"
compose=$backend/docker-compose.yaml
test -f "$compose"
grep -q -- '--replSet' "$compose"
grep -q 'rs.initiate' "$compose"
grep -q 'business-cockpit' "$compose"
grep -q 'axllent/mailpit:v' "$compose"
grep -Eq 'image: mongo:[0-9]' "$compose"
! grep 'image:' "$compose" | grep -Evq 'image: [^ :]+:v?[0-9]+(\.[0-9]+)*$' || { echo "image without a version"; exit 1; }
! grep -qi kafka "$compose"
grep -q 'directConnection=true' "$config/application-local.yaml"
docker compose -f "$compose" config -q

echo "== PKG-059 index.html is not cached, files lie below /assets/"
nginx=docker/nginx/default.conf.template
grep -q 'location = /index.html' "$nginx"
grep -q 'Cache-Control "no-cache"' "$nginx"
grep -q 'try_files $uri $uri/ /index.html' "$nginx"
grep -q 'COPY packages/ui/dist /usr/share/nginx/html' docker/Dockerfile
grep -q "assetsDir: 'assets'" packages/ui/vite.config.ts
if [ -d packages/ui/dist ]; then
  ! grep -Eo '(src|href)="[^"]*"' packages/ui/dist/index.html | grep -v '"/assets/' || { echo "file outside /assets/"; exit 1; }
fi

echo "== BE-006 and BE-031 backend tests"
types_library=$(cd packages/bc-types >/dev/null && pwd)
(cd "$backend" && mvn -o -q -B verify -Dbc-types.local="$types_library")
echo "S05 passes"
