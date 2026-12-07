#!/usr/bin/env bash
# Pull the latest code and restart with zero data loss (database migrations run automatically on start).
set -euo pipefail
cd "$(dirname "$0")/.."
git pull --ff-only
docker compose up -d --build
docker image prune -f >/dev/null
for i in $(seq 1 40); do
  if docker compose exec -T api wget -qO- http://localhost:4000/health >/dev/null 2>&1; then echo "updated and healthy"; exit 0; fi
  sleep 3
done
echo "!! not healthy after update: docker compose logs api --tail 100"; exit 1
