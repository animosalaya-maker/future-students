#!/usr/bin/env bash
# First-time install on a fresh Ubuntu 22.04/24.04 server (Hetzner Cloud or similar).
# Run from the repository folder:   sudo ./deploy/install.sh
# Non-interactive:  sudo DOMAIN=app.example.com SUPER_ADMIN_EMAIL=me@example.com ./deploy/install.sh
set -euo pipefail
cd "$(dirname "$0")/.."

if [ "$(id -u)" -ne 0 ]; then echo "Run with sudo"; exit 1; fi

# 1) Docker
if ! command -v docker >/dev/null 2>&1; then
  echo ">> Installing Docker"
  apt-get update -y
  apt-get install -y ca-certificates curl
  curl -fsSL https://get.docker.com | sh
fi

# 2) Firewall: SSH + web only (the database is never exposed)
if command -v ufw >/dev/null 2>&1; then
  ufw allow OpenSSH >/dev/null; ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; ufw allow 443/udp >/dev/null
  ufw --force enable >/dev/null
fi

# 3) .env with strong random secrets (kept if it already exists)
if [ ! -f .env ]; then
  DOMAIN="${DOMAIN:-}"; SUPER_ADMIN_EMAIL="${SUPER_ADMIN_EMAIL:-}"
  [ -z "$DOMAIN" ] && read -rp "Domain for the platform (e.g. app.example.com): " DOMAIN
  [ -z "$SUPER_ADMIN_EMAIL" ] && read -rp "Platform admin email: " SUPER_ADMIN_EMAIL
  ADMIN_PASS="$(openssl rand -base64 18 | tr -d '/+=' | cut -c1-16)9a"
  cat > .env <<EOF
DOMAIN=${DOMAIN}
ACME_EMAIL=${SUPER_ADMIN_EMAIL}
DB_PASSWORD=$(openssl rand -hex 24)
DB_ADMIN_PASSWORD=$(openssl rand -hex 24)
JWT_SECRET=$(openssl rand -hex 48)
FILE_SIGNING_SECRET=$(openssl rand -hex 48)
SUPER_ADMIN_EMAIL=${SUPER_ADMIN_EMAIL}
SUPER_ADMIN_PASSWORD=${ADMIN_PASS}
CORS_ORIGINS=
SMS_PROVIDER=twilio
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_FROM=
GOOGLE_CLIENT_IDS=
FCM_SERVICE_ACCOUNT_JSON=
DEMO_DATA=false
BACKUP_RETENTION_DAYS=14
EOF
  chmod 600 .env
  echo ">> Created .env (secrets generated). Platform admin password: ${ADMIN_PASS}"
  echo "   Save it now, and change it after the first login."
fi
mkdir -p backups && chmod 700 backups

# 4) Build and start
docker compose up -d --build

# 5) Wait until healthy
DOMAIN_VALUE="$(grep '^DOMAIN=' .env | cut -d= -f2)"
echo ">> Waiting for the API..."
for i in $(seq 1 60); do
  if docker compose exec -T api wget -qO- http://localhost:4000/health >/dev/null 2>&1; then
    echo ">> Running. Dashboard: https://${DOMAIN_VALUE}/dashboard/"
    echo "   If HTTPS is not ready yet, check that the DNS A record of ${DOMAIN_VALUE} points to this server's IP."
    exit 0
  fi
  sleep 3
done
echo "!! The API did not become healthy. Logs: docker compose logs api --tail 100"
exit 1
