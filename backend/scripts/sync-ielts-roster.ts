import * as dotenv from 'dotenv';
import * as path from 'path';
import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import * as bcrypt from 'bcrypt';

/**
 * Sync classes + members + student users from IELTS Hub roster.
 * Matches production VPS schema: table `users` (passwordHash, legacy_role, text ids).
 * Never overwrites existing passwords.
 *
 * Usage:
 *   pnpm sync:roster-ielts
 *   pnpm sync:roster-ielts:dry
 */
const args = process.argv.slice(2);
const envIdx = args.indexOf('--env');
dotenv.config({
  path: envIdx >= 0 ? args[envIdx + 1] : path.join(__dirname, '..', '.env'),
});
const dryRun = args.includes('--dry-run');

type HubStudent = {
  username: string;
  fullName: string | null;
  classCodes: string[];
  accountStatus: 'ACTIVE' | 'INACTIVE';
  updatedAt: string;
};

type HubPage = {
  students: HubStudent[];
  nextCursor: string | null;
};

function hubConfig() {
  const base = (
    process.env.IELTS_HUB_BASE_URL ||
    process.env.WEWIN_IELTS_URL ||
    ''
  )
    .trim()
    .replace(/\/+$/, '');
  const key = process.env.WEWIN_HUB_API_KEY?.trim() || '';
  if (!base) throw new Error('Missing IELTS_HUB_BASE_URL');
  if (key.length < 16) throw new Error('Missing WEWIN_HUB_API_KEY (≥16)');
  return { base, key };
}

async function fetchAllRoster(): Promise<HubStudent[]> {
  const { base, key } = hubConfig();
  const out: HubStudent[] = [];
  let cursor: string | null = null;
  for (let i = 0; i < 50; i++) {
    const qs = new URLSearchParams({ take: '500', status: 'ALL' });
    if (cursor) qs.set('cursor', cursor);
    const res = await fetch(`${base}/api/hub/roster?${qs}`, {
      headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' },
    });
    if (!res.ok) {
      throw new Error(
        `hub roster HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`,
      );
    }
    const page = (await res.json()) as HubPage;
    out.push(...(page.students || []));
    if (!page.nextCursor) break;
    cursor = page.nextCursor;
  }
  return out;
}

async function main() {
  const url = process.env.NEON_DATABASE_URL || process.env.DATABASE_URL;
  if (!url) throw new Error('Missing DATABASE_URL / NEON_DATABASE_URL');

  console.log(`IELTS roster → gameslib${dryRun ? ' (dry-run)' : ''}`);
  const roster = await fetchAllRoster();
  const active = roster.filter((s) => s.accountStatus === 'ACTIVE');
  const inactive = roster.filter((s) => s.accountStatus === 'INACTIVE');
  console.log(
    `Hub: ${roster.length} (active=${active.length}, inactive=${inactive.length})`,
  );

  const byClass = new Map<string, HubStudent[]>();
  for (const s of active) {
    for (const code of s.classCodes) {
      const list = byClass.get(code) ?? [];
      list.push(s);
      byClass.set(code, list);
    }
  }
  console.log(`Active class codes: ${byClass.size}`);
  if (dryRun) {
    console.log(
      'Sample:',
      [...byClass.entries()]
        .slice(0, 5)
        .map(([c, m]) => ({ code: c, n: m.length })),
    );
    return;
  }

  const host = new URL(url).hostname;
  const isLocal = ['localhost', '127.0.0.1', '::1'].includes(host);
  const ds = new DataSource({
    type: 'postgres',
    url,
    ssl: isLocal ? false : { rejectUnauthorized: false },
  });
  await ds.initialize();

  let createdUsers = 0;
  let updatedUsers = 0;
  let deactivated = 0;
  let createdClasses = 0;
  let addedMembers = 0;
  let removedMembers = 0;

  const runner = ds.createQueryRunner();
  await runner.startTransaction();
  try {
    for (const s of active) {
      const name = (s.fullName || s.username).trim().slice(0, 200);
      const existing: { id: string }[] = await runner.query(
        `SELECT id FROM users
         WHERE LOWER(username) = LOWER($1) AND delete_at IS NULL
         LIMIT 1`,
        [s.username],
      );
      if (existing.length) {
        await runner.query(
          `UPDATE users SET name = $2, is_active = true, "updatedAt" = NOW(), update_at = NOW()
           WHERE id = $1`,
          [existing[0].id, name],
        );
        updatedUsers += 1;
      } else {
        const hash = await bcrypt.hash('123', 10);
        const id = randomUUID();
        await runner.query(
          `INSERT INTO users (id, name, username, "passwordHash", legacy_role, is_active, "createdAt", "updatedAt", create_at, update_at)
           VALUES ($1, $2, $3, $4, 0, true, NOW(), NOW(), NOW(), NOW())`,
          [id, name, s.username, hash],
        );
        createdUsers += 1;
      }
    }

    for (const s of inactive) {
      const res: { id: string }[] = await runner.query(
        `UPDATE users SET is_active = false, "updatedAt" = NOW(), update_at = NOW()
         WHERE LOWER(username) = LOWER($1)
           AND delete_at IS NULL
           AND legacy_role = 0
           AND is_active = true
         RETURNING id`,
        [s.username],
      );
      deactivated += res.length;
    }

    const users: { id: string; username: string }[] = await runner.query(
      `SELECT id, username FROM users
       WHERE username IS NOT NULL AND delete_at IS NULL`,
    );
    const userByCode = new Map(
      users.map((u) => [u.username.toLowerCase(), u.id]),
    );

    for (const [classCode, members] of byClass) {
      const existing: { id: string; delete_at: Date | null }[] =
        await runner.query(`SELECT id, delete_at FROM classes WHERE code = $1`, [
          classCode,
        ]);
      let classId: string;
      if (existing.length) {
        if (existing[0].delete_at) continue;
        classId = existing[0].id;
        await runner.query(
          `UPDATE classes SET source = 'ielts', "updatedAt" = NOW(), update_at = NOW() WHERE id = $1`,
          [classId],
        );
      } else {
        classId = randomUUID();
        await runner.query(
          `INSERT INTO classes (id, code, name, description, source, is_active, "createdAt", "updatedAt", create_at, update_at)
           VALUES ($1, $2, $3, $4, 'ielts', true, NOW(), NOW(), NOW(), NOW())`,
          [classId, classCode, classCode, 'Synced from IELTS Hub roster'],
        );
        createdClasses += 1;
      }

      const desired = new Set<string>();
      for (const m of members) {
        const id = userByCode.get(m.username.toLowerCase());
        if (id) desired.add(id);
      }

      const current: { user_id: string }[] = await runner.query(
        `SELECT user_id FROM class_members WHERE class_id = $1 AND delete_at IS NULL`,
        [classId],
      );
      const currentIds = new Set(current.map((r) => r.user_id));
      const toAdd = [...desired].filter((id) => !currentIds.has(id));
      const toRemove = [...currentIds].filter((id) => !desired.has(id));

      for (const userId of toAdd) {
        await runner.query(
          `INSERT INTO class_members (id, class_id, user_id, added_at, is_active, create_at, update_at)
           VALUES ($1, $2, $3, NOW(), true, NOW(), NOW())
           ON CONFLICT DO NOTHING`,
          [randomUUID(), classId, userId],
        );
        addedMembers += 1;
      }
      if (toRemove.length) {
        const rem: { id: string }[] = await runner.query(
          `DELETE FROM class_members
           WHERE class_id = $1 AND user_id = ANY($2::text[])
           RETURNING id`,
          [classId, toRemove],
        );
        removedMembers += rem.length;
      }
    }

    await runner.commitTransaction();
  } catch (e) {
    await runner.rollbackTransaction();
    throw e;
  } finally {
    await runner.release();
    await ds.destroy();
  }

  console.log(
    JSON.stringify(
      {
        createdUsers,
        updatedUsers,
        deactivated,
        createdClasses,
        addedMembers,
        removedMembers,
        classes: byClass.size,
      },
      null,
      2,
    ),
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
