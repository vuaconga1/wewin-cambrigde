# Deploy WeWIN API + Postgres on SuperData VPS

**Architecture:** Frontend stays on **Vercel** (`cambrigde.wewin.edu.vn`).  
API: `https://api.cambrigde.wewin.edu.vn` on SuperData VPS `27.0.15.229`.

## Production status (2026-12-05)

VPS already ran Nginx + system Postgres 18 + PM2 (IELTS / DailyTalk), so Cambridge API was deployed the **same way** (not Docker) to avoid port 80/443 conflicts:

| Item | Value |
|------|--------|
| App path | `/var/www/wewin-cambridge-api` |
| Process | PM2 `wewin-cambridge-api` (port `8080`) |
| DB | Postgres `wewin_cambridge` (user `wewin`, localhost only) |
| Nginx | `/etc/nginx/sites-available/wewin-cambridge-api` + Let's Encrypt |
| Backup | cron `15 3 * * *` → `/var/backups/wewin-cambridge/` (14 days) |

Swagger: https://api.cambrigde.wewin.edu.vn/api/docs

### Frontend cutover (still needed)

On the Vercel (or host) project for the Cambridge frontend, set:

```
NEXT_PUBLIC_API_URL=https://api.cambrigde.wewin.edu.vn
```

Then redeploy. Domain `cambrigde.wewin.edu.vn` must have a DNS A/CNAME to that frontend host.

---

## Alternate path: Docker Compose

Use the files below only on a **clean** VPS (no existing Nginx on 80/443).

## 0. DNS

Create an A record:

| Host | Type | Value |
|------|------|-------|
| `api.cambrigde` | A | `27.0.15.229` |

Keep `cambrigde.wewin.edu.vn` pointing at **Vercel**.

## 1. VPS prep

```bash
ssh root@27.0.15.229
# optional helper:
# bash deploy/setup-vps.sh   # after clone, or install Docker manually
curl -fsSL https://get.docker.com | sh
```

Open firewall: **22, 80, 443**. Do **not** open **5432**.

Clone the repo (example path):

```bash
mkdir -p /opt && cd /opt
git clone <YOUR_REPO_URL> wewin-cambrigde
cd wewin-cambrigde
cp deploy/.env.prod.example .env.prod
nano .env.prod   # strong POSTGRES_PASSWORD + JWT secrets + CORS
```

## 2. First boot (HTTP → TLS)

`deploy/nginx/api.conf` starts as **HTTP-only** so Nginx can boot before certificates exist:

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
```

Obtain Let's Encrypt cert:

```bash
set -a && source .env.prod && set +a
docker compose -f docker-compose.prod.yml --env-file .env.prod --profile certbot run --rm certbot \
  certonly --webroot -w /var/www/certbot \
  -d "$API_DOMAIN" \
  --email "$CERTBOT_EMAIL" \
  --agree-tos --no-eff-email
```

Enable HTTPS and reload:

```bash
cp deploy/nginx/api.ssl.conf deploy/nginx/api.conf
docker compose -f docker-compose.prod.yml --env-file .env.prod exec nginx nginx -t
docker compose -f docker-compose.prod.yml --env-file .env.prod exec nginx nginx -s reload
```

On the VPS, after enabling TLS, avoid resetting `api.conf` on `git pull` (re-run the `cp api.ssl.conf` step if needed). The SSL template in git is always `api.ssl.conf`.

Renewal (monthly cron is fine):

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod --profile certbot run --rm certbot renew
docker compose -f docker-compose.prod.yml --env-file .env.prod exec nginx nginx -s reload
```

## 3. Migrate database from Neon

Follow [migrate-from-neon.md](./migrate-from-neon.md).

## 4. Daily backups

```bash
chmod +x deploy/backup-postgres.sh
./deploy/backup-postgres.sh
```

Cron (03:15 server time):

```cron
15 3 * * * cd /opt/wewin-cambrigde && ./deploy/backup-postgres.sh >> /var/log/wewin-pg-backup.log 2>&1
```

Copy `deploy/backups/*.sql.gz` off the VPS periodically (`scp`, Drive, S3, …).

## 5. Point Vercel at the new API

In Vercel project env:

- `NEXT_PUBLIC_API_URL=https://api.cambrigde.wewin.edu.vn`

Redeploy frontend. Smoke-test login + `/api/docs`.

## 6. Cutover checklist

- [ ] DNS `api.cambrigde` → VPS
- [ ] TLS works (`https://api.cambrigde.wewin.edu.vn/api/docs`)
- [ ] Neon dump restored; row counts look right
- [ ] Backup cron installed; at least one dump exists
- [ ] Vercel `NEXT_PUBLIC_API_URL` updated + redeployed
- [ ] CORS / login OK from `https://cambrigde.wewin.edu.vn`
- [ ] After 24–48h stable: stop Railway API
- [ ] Keep Neon a few more days, then pause/delete

## Rollback

Set Vercel `NEXT_PUBLIC_API_URL` back to the Railway URL and redeploy.  
Keep Neon until you are sure VPS backups are good.

## Useful commands

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod ps
docker compose -f docker-compose.prod.yml --env-file .env.prod logs -f backend
docker stats
free -h
```
