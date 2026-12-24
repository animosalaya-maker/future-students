#!/usr/bin/env bash
# Builds the app for the browser into webapp/ (committed), so the server only copies it.
# Building Flutter on the small production server overloads it: always build here, then commit + deploy.
set -euo pipefail
cd "$(dirname "$0")/../mobile"
flutter build web --release --base-href /app/ --no-web-resources-cdn
rm -rf ../webapp && cp -r build/web ../webapp
find ../webapp -name '*.symbols' -delete
find ../webapp -name '*.map' -delete
# build.json changes with every build: open apps see it and reload to the new version
echo "{\"id\":\"$(date -u +%Y%m%d%H%M%S)\"}" > ../webapp/build.json
du -sh ../webapp
