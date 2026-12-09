# Migrate Neon → Postgres on VPS

Run this **after** `postgres` is healthy on the VPS and **before** pointing Vercel at the new API.

## Prerequisites

- Neon connection string (`NEON_DATABASE_URL`) with read access
- `pg_dump` / `psql` on your laptop **or** on the VPS (Postgres client tools)
- VPS repo checked out with `.env.prod` filled
- Stack up: `docker compose -f docker-compose.prod.yml --env-file .env.prod up -d postgres`

## 1. Dump from Neon (laptop or VPS)

```bash
# Prefer custom format for pg_restore; plain SQL also works
pg_dump "$NEON_DATABASE_URL" \
  --no-owner --no-acl \
  -F c \
  -f neon-wewin.dump
```

Plain SQL alternative:

```bash
pg_dump "$NEON_DATABASE_URL" --no-owner --no-acl -F p | gzip -c > neon-wewin.sql.gz
```

## 2. Copy dump onto the VPS

```bash
scp neon-wewin.dump root@27.0.15.229:/opt/wewin-cambrigde/deploy/backups/
```

## 3. Restore into Docker Postgres

From the repo root on the VPS:

```bash
# Custom format
docker compose -f docker-compose.prod.yml --env-file .env.prod exec -T postgres \
  pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner --no-acl \
  < deploy/backups/neon-wewin.dump
```

Or plain SQL:

```bash
gunzip -c deploy/backups/neon-wewin.sql.gz | \
  docker compose -f docker-compose.prod.yml --env-file .env.prod exec -T postgres \
  psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"
```

Load env vars first if needed:

```bash
set -a && source .env.prod && set +a
```

## 4. Verify

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod exec -T postgres \
  psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "\dt"

# Spot-check a few tables (adjust names to your schema)
docker compose -f docker-compose.prod.yml --env-file .env.prod exec -T postgres \
  psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT COUNT(*) FROM \"user\";"
```

Start / restart API and hit Swagger:

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d backend nginx
curl -sS http://127.0.0.1/api/docs   # via bootstrap HTTP, or https after Certbot
```

## 5. Cut over frontend

1. Vercel → Environment Variables → set  
   `NEXT_PUBLIC_API_URL=https://api.cambrigde.wewin.edu.vn`
2. Redeploy frontend
3. Smoke-test login / admin flows
4. Keep Neon read-only for a few days, then pause/delete when backups look good

## Notes

- Prefer a maintenance window: pause writes on old API (Railway) during dump→restore to avoid drift.
- Do **not** open host port `5432` publicly.
- Password in `POSTGRES_PASSWORD` should avoid raw `@ : / # ?` or URL-encode them in `DATABASE_URL` construction.
