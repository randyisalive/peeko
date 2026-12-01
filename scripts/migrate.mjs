import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';

const dbUrl =
  process.env.DATABASE_URL || 'postgresql://finsight:finsight@localhost:5432/finsight';

const pool = new Pool({ connectionString: dbUrl });
const drizzleDir = path.resolve(process.cwd(), 'drizzle');
const journalPath = path.join(drizzleDir, 'meta', '_journal.json');
const ADVISORY_LOCK_KEY = 73910421;

function splitSqlStatements(sql: string): string[] {
  return sql
    .split(/;\s*(?:\r?\n|$)/)
    .map((s) =>
      s
        .split('\n')
        .filter((l) => !l.trim().startsWith('--'))
        .join('\n')
        .trim()
    )
    .filter(Boolean);
}

async function main() {
  const client = await pool.connect();
  try {
    await client.query('SELECT pg_advisory_lock($1);', [ADVISORY_LOCK_KEY]);
    await client.query(
      'CREATE TABLE IF NOT EXISTS _finsight_migrations (id TEXT PRIMARY KEY, applied_at TEXT NOT NULL);'
    );

    const existing = await client.query('SELECT id FROM _finsight_migrations;');
    const appliedSet = new Set(existing.rows.map((r) => String(r.id)));
    const journal = JSON.parse(fs.readFileSync(journalPath, 'utf8'));

    for (const entry of journal.entries || []) {
      if (appliedSet.has(entry.tag)) continue;
      const sql = fs.readFileSync(path.join(drizzleDir, `${entry.tag}.sql`), 'utf8');
      const stmts = splitSqlStatements(sql);

      await client.query('BEGIN');
      try {
        for (const stmt of stmts) {
          await client.query(`${stmt};`);
        }
        await client.query(
          'INSERT INTO _finsight_migrations (id, applied_at) VALUES ($1, $2);',
          [entry.tag, new Date().toISOString()]
        );
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
      console.log(`Applied migration: ${entry.tag}`);
    }
    console.log('Migrations complete.');
  } finally {
    await client.query('SELECT pg_advisory_unlock($1);', [ADVISORY_LOCK_KEY]).catch(() => {});
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
