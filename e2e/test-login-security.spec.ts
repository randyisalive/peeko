import crypto from 'node:crypto';
import { Pool } from 'pg';
import { expect, test } from '@playwright/test';
import { runVersionedMigrations } from '../src/db/migrate';

const databaseUrl =
  process.env.E2E_DATABASE_URL ||
  'postgresql://finsight:finsight@127.0.0.1:5432/finsight_test';

test.describe('test login protections', () => {
  test.beforeAll(async () => {
    const pool = new Pool({ connectionString: databaseUrl, max: 1 });
    try {
      await runVersionedMigrations(pool);
    } finally {
      await pool.end();
    }
  });

  test('refuses a non-test email before creating a user or session', async ({ request }) => {
    const pool = new Pool({ connectionString: databaseUrl, max: 1 });
    const email = `outside-${crypto.randomUUID()}@example.com`;

    try {
      const response = await request.post('/api/auth/test-login', {
        data: { email },
      });

      expect(response.status()).toBe(404);
      expect(response.headers()['set-cookie']).toBeUndefined();

      const users = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
      expect(users.rowCount).toBe(0);
    } finally {
      await pool.end();
    }
  });

  test('refuses an existing non-test identity without provisioning or creating a session', async ({ request }) => {
    const pool = new Pool({ connectionString: databaseUrl, max: 1 });
    const userId = crypto.randomUUID();
    const email = `existing-google-${crypto.randomUUID()}@finsight.test`;
    const googleSub = `google:${crypto.randomUUID()}`;

    try {
      await pool.query(
        `INSERT INTO users (id, google_sub, email, name, avatar_url, is_active, created_at, updated_at)
         VALUES ($1, $2, $3, $4, '', TRUE, NOW()::text, NOW()::text)`,
        [userId, googleSub, email, 'Existing Google User']
      );
      const originalUser = await pool.query(
        'SELECT google_sub, name, updated_at FROM users WHERE id = $1',
        [userId]
      );

      const response = await request.post('/api/auth/test-login', {
        data: { email, name: 'Attempted Test Identity' },
      });

      expect(response.status()).toBe(404);
      expect(response.headers()['set-cookie']).toBeUndefined();

      const unchangedUser = await pool.query(
        'SELECT google_sub, name, updated_at FROM users WHERE id = $1',
        [userId]
      );
      expect(originalUser.rows[0]).toMatchObject({ google_sub: googleSub, name: 'Existing Google User' });
      expect(unchangedUser.rows).toEqual(originalUser.rows);

      const [sessions, profiles, settings] = await Promise.all([
        pool.query('SELECT id FROM sessions WHERE user_id = $1', [userId]),
        pool.query('SELECT id FROM profiles WHERE user_id = $1', [userId]),
        pool.query('SELECT id FROM settings WHERE user_id = $1', [userId]),
      ]);
      expect(sessions.rowCount).toBe(0);
      expect(profiles.rowCount).toBe(0);
      expect(settings.rowCount).toBe(0);
    } finally {
      await pool.query('DELETE FROM users WHERE id = $1', [userId]).catch(() => {});
      await pool.end();
    }
  });
});
