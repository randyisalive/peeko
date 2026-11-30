import { describe, expect, it } from 'vitest';
import { createClient } from '@libsql/client';
import { runVersionedMigrations } from '../migrate';

describe('versioned SQLite migrations', () => {
  it('applies all versioned migrations cleanly on a fresh DB and is idempotent on re-run', async () => {
    const client = createClient({ url: 'file::memory:' });

    const firstRun = await runVersionedMigrations(client);
    expect(firstRun.applied).toEqual([
      '0000_initial',
      '0001_phase1_phase2',
      '0002_phase3_phase4',
    ]);
    expect(firstRun.totalApplied).toBe(3);

    const tablesRes = await client.execute(
      `SELECT name FROM sqlite_master WHERE type='table' ORDER BY name;`
    );
    const tableNames = tablesRes.rows.map((r) => String(r.name));
    expect(tableNames).toContain('settings');
    expect(tableNames).toContain('transaction_splits');
    expect(tableNames).toContain('ai_usage_logs');
    expect(tableNames).toContain('sync_targets');
    expect(tableNames).toContain('_finsight_migrations');

    const secondRun = await runVersionedMigrations(client);
    expect(secondRun.applied).toEqual([]);
    expect(secondRun.totalApplied).toBe(3);
  });
});
