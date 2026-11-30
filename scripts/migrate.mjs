import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@libsql/client';

const dbUrl = process.env.DATABASE_URL || 'file:./data/finance.db';
if (dbUrl.startsWith('file:')) {
  const filePath = dbUrl.slice('file:'.length);
  if (filePath && filePath !== ':memory:') {
    fs.mkdirSync(path.dirname(path.resolve(process.cwd(), filePath)), { recursive: true });
  }
}

const client = createClient({ url: dbUrl });
const drizzleDir = path.resolve(process.cwd(), 'drizzle');
const journalPath = path.join(drizzleDir, 'meta', '_journal.json');

async function main() {
  await client.execute(`PRAGMA foreign_keys = ON;`);
  await client.execute(
    `CREATE TABLE IF NOT EXISTS _finsight_migrations (id TEXT PRIMARY KEY, applied_at TEXT NOT NULL);`
  );

  const existing = await client.execute(`SELECT id FROM _finsight_migrations;`);
  const appliedSet = new Set(existing.rows.map((r) => String(r.id)));
  const journal = JSON.parse(fs.readFileSync(journalPath, 'utf8'));

  for (const entry of journal.entries || []) {
    if (appliedSet.has(entry.tag)) continue;
    const sql = fs.readFileSync(path.join(drizzleDir, `${entry.tag}.sql`), 'utf8');
    const stmts = sql
      .split(/;\s*(?:\r?\n|$)/)
      .map((s) =>
        s
          .split('\n')
          .filter((l) => !l.trim().startsWith('--'))
          .join('\n')
          .trim()
      )
      .filter(Boolean);

    for (const stmt of stmts) {
      const m = stmt.match(/^ALTER\s+TABLE\s+([a-zA-Z0-9_]+)\s+ADD\s+COLUMN\s+([a-zA-Z0-9_]+)\s+/i);
      if (m) {
        const info = await client.execute(`PRAGMA table_info(${m[1]});`);
        if (info.rows.some((r) => String(r.name) === m[2])) continue;
      }
      await client.execute(`${stmt};`);
    }

    await client.execute({
      sql: `INSERT INTO _finsight_migrations (id, applied_at) VALUES (?, ?);`,
      args: [entry.tag, new Date().toISOString()],
    });
    console.log(`Applied migration: ${entry.tag}`);
  }
  console.log('Migrations complete.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
