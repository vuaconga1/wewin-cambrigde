#!/usr/bin/env bash
# One-time-ish VPS bootstrap helpers (Ubuntu/Debian).
# Review before running. Does not replace reading deploy/README.md.

set -euo pipefail

echo "==> Installing Docker (if missing)"
if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sh
  systemctl enable --now docker
fi

echo "==> UFW basics (22/80/443)"
if command -v ufw >/dev/null 2>&1; then
  ufw allow OpenSSH
  ufw allow 80/tcp
  ufw allow 443/tcp
  ufw --force enable || true
  ufw status
else
  echo "ufw not installed — open 22/80/443 in SuperData firewall if needed"
fi

echo "==> Reminder: do NOT publish Postgres 5432 publicly"
echo "Next: clone repo → cp deploy/.env.prod.example .env.prod → fill secrets → see deploy/README.md"
