import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Pool } from 'pg';
import { runVersionedMigrations } from '../migrate';

const ADMIN_PG_URL =
  process.env.TEST_POSTGRES_ADMIN_URL ||
  'postgresql://finsight:finsight@127.0.0.1:5432/postgres';
const TEST_DB_NAME = 'finsight_unit_migrate_test';
const TEST_DB_URL =
  process.env.TEST_POSTGRES_UNIT_URL ||
  `postgresql://finsight:finsight@127.0.0.1:5432/${TEST_DB_NAME}`;

describe('versioned PostgreSQL migrations', () => {
  let adminPool: Pool;
  let testPool: Pool;

  beforeAll(async () => {
    adminPool = new Pool({ connectionString: ADMIN_PG_URL });
    await adminPool.query(
      `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid();`,
      [TEST_DB_NAME]
    );
    await adminPool.query(`DROP DATABASE IF EXISTS ${TEST_DB_NAME};`);
    await adminPool.query(`CREATE DATABASE ${TEST_DB_NAME};`);
    testPool = new Pool({ connectionString: TEST_DB_URL });
  });

  afterAll(async () => {
    await testPool?.end();
    await adminPool?.query(
      `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid();`,
      [TEST_DB_NAME]
    );
    await adminPool?.query(`DROP DATABASE IF EXISTS ${TEST_DB_NAME};`);
    await adminPool?.end();
  });

  it('applies PostgreSQL schema idempotently, uses 64-bit bigint amounts, and provisions users safely', async () => {
    const firstRun = await runVersionedMigrations(testPool);
    expect(firstRun.applied).toEqual([
      '0000_postgres_init', '0001_phase9', '0002_feature_requests', '0003_user_status',
      '0004_daily_spending', '0005_refund_links', '0006_saved_spending_filters',
      '0007_income_and_monthly_plan', '0008_planned_cash_loan',
    ]);
    expect(firstRun.totalApplied).toBe(9);

    const tablesRes = await testPool.query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name;`
    );
    const tableNames = tablesRes.rows.map((r) => r.table_name);
    for (const expected of [
      'users',
      'sessions',
      'settings',
      'profiles',
      'accounts',
      'statement_reviews',
      'categories',
      'loans',
      'savings_goals',
      'recurring_transactions',
      'transactions',
      'transaction_splits',
      'saved_spending_filters',
      'csv_presets',
      'fx_rates',
      'holdings',
      'net_worth_snapshots',
      'ai_reports',
      'ai_usage_logs',
      'sync_targets',
      'categorization_rules',
      'ious',
      'attachments',
      'category_budget_overrides',
      'monthly_plans',
      'alert_rules',
      'alert_dismissals',
      'webhook_targets',
      'bug_reports',
      'feature_requests',
      '_finsight_migrations',
    ]) {
      expect(tableNames).toContain(expected);
    }

    const settingsColsRes = await testPool.query<{ column_name: string }>(
      `SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'settings';`
    );
    expect(settingsColsRes.rows.some((c) => c.column_name === 'last_seen_version')).toBe(true);
    expect(settingsColsRes.rows.some((c) => c.column_name === 'daily_spending_enabled')).toBe(true);
    expect(settingsColsRes.rows.some((c) => c.column_name === 'income_recognition_mode')).toBe(true);
    expect(settingsColsRes.rows.some((c) => c.column_name === 'income_surplus_behavior')).toBe(true);

    const txColsRes = await testPool.query<{ column_name: string; data_type: string }>(
      `SELECT column_name, data_type FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'transactions';`
    );
    expect(txColsRes.rows).toContainEqual({ column_name: 'refund_of_transaction_id', data_type: 'integer' });
    const amountCol = txColsRes.rows.find((c) => c.column_name === 'amount');
    expect(amountCol?.data_type).toBe('bigint');
    expect(txColsRes.rows.some((c) => c.column_name === 'user_id')).toBe(true);
    expect(txColsRes.rows.some((c) => c.column_name === 'deleted_at')).toBe(true);

    const secondRun = await runVersionedMigrations(testPool);
    expect(secondRun.applied).toEqual([]);
    expect(secondRun.totalApplied).toBe(9);

    const monthlyPlanColsRes = await testPool.query<{ column_name: string }>(
      `SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'monthly_plans';`
    );
    expect(
      monthlyPlanColsRes.rows.some((c) => c.column_name === 'planned_loan_installment_minor')
    ).toBe(true);
    expect(monthlyPlanColsRes.rows.some((c) => c.column_name === 'planned_loan_name')).toBe(true);

    vi.stubEnv('DATABASE_URL', TEST_DB_URL);
    vi.resetModules();
    const { db, pool, provisionNewUser } = await import('../index');
    const { categories, fxRates, profiles, settings, users } = await import('../schema');
    const { eq } = await import('drizzle-orm');

    const nowIso = new Date().toISOString();
    const userId = 'unit-test-user-1';
    const [user] = await db.insert(users).values({
      id: userId,
      googleSub: 'google-sub-unit-1',
      email: 'unit1@finsight.test',
      name: 'Unit One',
      avatarUrl: '',
      createdAt: nowIso,
      updatedAt: nowIso,
    }).returning({ isActive: users.isActive });
    expect(user.isActive).toBe(true);

    const firstProvision = await provisionNewUser(userId);
    const secondProvision = await provisionNewUser(userId);
    expect(secondProvision.activeProfileId).toBe(firstProvision.activeProfileId);

    const userSettings = await db.select().from(settings).where(eq(settings.userId, userId));
    const userProfiles = await db.select().from(profiles).where(eq(profiles.userId, userId));
    const userCats = await db.select().from(categories).where(eq(categories.userId, userId));
    expect(userSettings[0]?.dailySpendingEnabled).toBe(true);
    const userFx = await db.select().from(fxRates).where(eq(fxRates.userId, userId));

    expect(userSettings).toHaveLength(1);
    expect(userProfiles).toHaveLength(1);
    expect(userCats.length).toBeGreaterThanOrEqual(10);
    expect(userFx.length).toBeGreaterThanOrEqual(5);

    await pool.end();
    vi.unstubAllEnvs();
  });
});
