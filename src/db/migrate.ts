import fs from 'node:fs';
import path from 'node:path';
import type { Client } from '@libsql/client';

interface JournalEntry {
  idx: number;
  tag: string;
}

const EMBEDDED_MIGRATIONS: Record<string, string> = {
  '0000_initial': `
CREATE TABLE IF NOT EXISTS settings (
  id INTEGER PRIMARY KEY,
  currency TEXT NOT NULL DEFAULT 'USD',
  theme TEXT NOT NULL DEFAULT 'system',
  emergency_fund_target_months INTEGER NOT NULL DEFAULT 6,
  needs_target_pct INTEGER NOT NULL DEFAULT 50,
  wants_target_pct INTEGER NOT NULL DEFAULT 30,
  savings_target_pct INTEGER NOT NULL DEFAULT 20,
  nine_router_base_url TEXT NOT NULL DEFAULT 'http://localhost:20128/v1',
  nine_router_api_key TEXT NOT NULL DEFAULT '',
  nine_router_model TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  balance INTEGER NOT NULL DEFAULT 0,
  is_liquid INTEGER NOT NULL DEFAULT 1,
  institution TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  bucket TEXT NOT NULL,
  is_fixed INTEGER NOT NULL DEFAULT 0,
  monthly_budget INTEGER NOT NULL DEFAULT 0,
  color TEXT NOT NULL DEFAULT '#0ea5e9',
  icon TEXT NOT NULL DEFAULT 'tag'
);
CREATE TABLE IF NOT EXISTS loans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  lender TEXT NOT NULL DEFAULT '',
  loan_type TEXT NOT NULL DEFAULT 'personal',
  original_principal INTEGER NOT NULL,
  current_balance INTEGER NOT NULL,
  apr REAL NOT NULL DEFAULT 0,
  minimum_payment INTEGER NOT NULL DEFAULT 0,
  due_day INTEGER NOT NULL DEFAULT 15,
  term_months INTEGER NOT NULL DEFAULT 36,
  start_date TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS savings_goals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  target_amount INTEGER NOT NULL,
  current_amount INTEGER NOT NULL DEFAULT 0,
  target_date TEXT,
  monthly_contribution INTEGER NOT NULL DEFAULT 0,
  category TEXT NOT NULL DEFAULT 'sinking_fund',
  priority INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS recurring_transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  amount INTEGER NOT NULL,
  type TEXT NOT NULL,
  frequency TEXT NOT NULL DEFAULT 'monthly',
  day_of_month INTEGER NOT NULL DEFAULT 1,
  next_due_date TEXT NOT NULL,
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  account_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  amount INTEGER NOT NULL,
  type TEXT NOT NULL,
  description TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '[]',
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  account_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
  to_account_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
  loan_id INTEGER REFERENCES loans(id) ON DELETE SET NULL,
  goal_id INTEGER REFERENCES savings_goals(id) ON DELETE SET NULL,
  recurring_id INTEGER REFERENCES recurring_transactions(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS net_worth_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  month TEXT NOT NULL UNIQUE,
  total_assets INTEGER NOT NULL,
  total_liabilities INTEGER NOT NULL,
  net_worth INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ai_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  month TEXT NOT NULL,
  report_type TEXT NOT NULL DEFAULT 'monthly_breakdown',
  model TEXT NOT NULL DEFAULT '',
  payload_json TEXT NOT NULL,
  response_json TEXT,
  raw_markdown TEXT NOT NULL,
  created_at TEXT NOT NULL
);`,
  '0001_phase1_phase2': `
CREATE TABLE IF NOT EXISTS transaction_splits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  transaction_id INTEGER NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  amount INTEGER NOT NULL,
  note TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS csv_presets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  date_col INTEGER NOT NULL DEFAULT 0,
  desc_col INTEGER NOT NULL DEFAULT 1,
  amount_col INTEGER NOT NULL DEFAULT 2,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS fx_rates (
  currency TEXT PRIMARY KEY,
  rate_to_base REAL NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS holdings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
  symbol TEXT NOT NULL,
  name TEXT NOT NULL,
  asset_class TEXT NOT NULL DEFAULT 'etf',
  quantity REAL NOT NULL DEFAULT 1,
  cost_basis INTEGER NOT NULL DEFAULT 0,
  market_value INTEGER NOT NULL DEFAULT 0,
  target_allocation_pct REAL NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);
ALTER TABLE accounts ADD COLUMN currency TEXT NOT NULL DEFAULT '';
ALTER TABLE accounts ADD COLUMN credit_limit INTEGER NOT NULL DEFAULT 0;
ALTER TABLE accounts ADD COLUMN statement_closing_day INTEGER;
ALTER TABLE accounts ADD COLUMN payment_due_day INTEGER;
ALTER TABLE recurring_transactions ADD COLUMN auto_post INTEGER NOT NULL DEFAULT 0;
ALTER TABLE transactions ADD COLUMN is_tax_deductible INTEGER NOT NULL DEFAULT 0;`,
  '0002_phase3_phase4': `
CREATE TABLE IF NOT EXISTS ai_usage_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task TEXT NOT NULL,
  model TEXT NOT NULL DEFAULT '',
  prompt_tokens INTEGER NOT NULL DEFAULT 0,
  completion_tokens INTEGER NOT NULL DEFAULT 0,
  total_tokens INTEGER NOT NULL DEFAULT 0,
  latency_ms INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ok',
  error_message TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sync_targets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  target_type TEXT NOT NULL,
  endpoint_url TEXT NOT NULL DEFAULT '',
  bucket_or_path TEXT NOT NULL DEFAULT '',
  username TEXT NOT NULL DEFAULT '',
  secret TEXT NOT NULL DEFAULT '',
  encrypt_backup INTEGER NOT NULL DEFAULT 1,
  schedule TEXT NOT NULL DEFAULT 'manual',
  last_synced_at TEXT,
  last_status TEXT NOT NULL DEFAULT 'never',
  last_error TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
ALTER TABLE settings ADD COLUMN nine_router_fast_model TEXT NOT NULL DEFAULT '';
ALTER TABLE settings ADD COLUMN nine_router_reasoning_model TEXT NOT NULL DEFAULT '';
ALTER TABLE settings ADD COLUMN nine_router_vision_model TEXT NOT NULL DEFAULT '';
ALTER TABLE settings ADD COLUMN lock_enabled INTEGER NOT NULL DEFAULT 0;
ALTER TABLE settings ADD COLUMN lock_hash TEXT NOT NULL DEFAULT '';
ALTER TABLE settings ADD COLUMN lock_secret TEXT NOT NULL DEFAULT '';`,
  '0003_phase5_phase6': `
CREATE TABLE IF NOT EXISTS categorization_rules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pattern TEXT NOT NULL,
  match_type TEXT NOT NULL DEFAULT 'contains',
  tx_type TEXT NOT NULL DEFAULT 'any',
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  account_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
  tags TEXT NOT NULL DEFAULT '[]',
  priority INTEGER NOT NULL DEFAULT 100,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS profiles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#0ea5e9',
  icon TEXT NOT NULL DEFAULT 'user',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ious (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  person_name TEXT NOT NULL,
  direction TEXT NOT NULL DEFAULT 'owed_to_me',
  amount INTEGER NOT NULL,
  settled_amount INTEGER NOT NULL DEFAULT 0,
  description TEXT NOT NULL,
  due_date TEXT,
  status TEXT NOT NULL DEFAULT 'open',
  transaction_id INTEGER REFERENCES transactions(id) ON DELETE SET NULL,
  profile_id INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
ALTER TABLE settings ADD COLUMN onboarding_completed INTEGER NOT NULL DEFAULT 0;
ALTER TABLE settings ADD COLUMN active_profile_id INTEGER NOT NULL DEFAULT 1;
ALTER TABLE categories ADD COLUMN rollover_enabled INTEGER NOT NULL DEFAULT 0;
ALTER TABLE accounts ADD COLUMN profile_id INTEGER NOT NULL DEFAULT 1;
ALTER TABLE transactions ADD COLUMN profile_id INTEGER NOT NULL DEFAULT 1;
ALTER TABLE loans ADD COLUMN profile_id INTEGER NOT NULL DEFAULT 1;
ALTER TABLE savings_goals ADD COLUMN profile_id INTEGER NOT NULL DEFAULT 1;
ALTER TABLE net_worth_snapshots ADD COLUMN savings_rate_pct REAL NOT NULL DEFAULT 0;
ALTER TABLE net_worth_snapshots ADD COLUMN monthly_income INTEGER NOT NULL DEFAULT 0;
ALTER TABLE net_worth_snapshots ADD COLUMN monthly_expenses INTEGER NOT NULL DEFAULT 0;`,
  '0004_dynamic_recurring_date': `
ALTER TABLE recurring_transactions ADD COLUMN date_rule TEXT NOT NULL DEFAULT 'fixed_day';
ALTER TABLE recurring_transactions ADD COLUMN business_day_offset INTEGER NOT NULL DEFAULT 2;`,
  '0005_statement_reviews': `CREATE TABLE IF NOT EXISTS statement_reviews (
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  month TEXT NOT NULL,
  currency TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  opening_balance INTEGER NOT NULL,
  closing_balance INTEGER NOT NULL,
  statement_rows TEXT NOT NULL DEFAULT '[]',
  completed_at TEXT,
  PRIMARY KEY (account_id, month)
);
`,
};

function loadMigrationEntries(): Array<{ tag: string; sql: string }> {
  const drizzleDir = path.resolve(process.cwd(), 'drizzle');
  const journalPath = path.join(drizzleDir, 'meta', '_journal.json');

  if (fs.existsSync(journalPath)) {
    const journal = JSON.parse(fs.readFileSync(journalPath, 'utf8')) as {
      entries?: JournalEntry[];
    };
    if (Array.isArray(journal.entries) && journal.entries.length > 0) {
      return journal.entries.map((entry) => {
        const sqlPath = path.join(drizzleDir, `${entry.tag}.sql`);
        const sql = fs.existsSync(sqlPath)
          ? fs.readFileSync(sqlPath, 'utf8')
          : EMBEDDED_MIGRATIONS[entry.tag] ?? '';
        return { tag: entry.tag, sql };
      });
    }
  }

  return Object.entries(EMBEDDED_MIGRATIONS).map(([tag, sql]) => ({ tag, sql }));
}

function splitSqlStatements(sql: string): string[] {
  return sql
    .split(/;\s*(?:\r?\n|$)/)
    .map((s) =>
      s
        .split('\n')
        .filter((line) => !line.trim().startsWith('--'))
        .join('\n')
        .trim()
    )
    .filter(Boolean);
}

async function columnExists(libsqlClient: Client, table: string, column: string): Promise<boolean> {
  const res = await libsqlClient.execute(`PRAGMA table_info(${table});`);
  return res.rows.some((r) => String(r.name) === column);
}

/**
 * Executes versioned Drizzle SQL migrations idempotently, tracking applied tags in `_finsight_migrations`.
 * Safely guards `ALTER TABLE ... ADD COLUMN ...` statements if a column already exists in a pre-migration DB.
 */
export async function runVersionedMigrations(libsqlClient: Client): Promise<{
  applied: string[];
  totalApplied: number;
}> {
  await libsqlClient.execute(`PRAGMA foreign_keys = ON;`);
  await libsqlClient.execute(`
    CREATE TABLE IF NOT EXISTS _finsight_migrations (
      id TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL
    );
  `);

  const existing = await libsqlClient.execute(`SELECT id FROM _finsight_migrations;`);
  const appliedSet = new Set(existing.rows.map((r) => String(r.id)));
  const entries = loadMigrationEntries();
  const newlyApplied: string[] = [];

  for (const entry of entries) {
    if (appliedSet.has(entry.tag)) continue;

    const statements = splitSqlStatements(entry.sql);
    for (const stmt of statements) {
      const alterMatch = stmt.match(/^ALTER\s+TABLE\s+([a-zA-Z0-9_]+)\s+ADD\s+COLUMN\s+([a-zA-Z0-9_]+)\s+/i);
      if (alterMatch) {
        const [, tableName, colName] = alterMatch;
        if (await columnExists(libsqlClient, tableName, colName)) {
          continue;
        }
      }
      await libsqlClient.execute(`${stmt};`);
    }

    await libsqlClient.execute({
      sql: `INSERT INTO _finsight_migrations (id, applied_at) VALUES (?, ?);`,
      args: [entry.tag, new Date().toISOString()],
    });
    newlyApplied.push(entry.tag);
  }

  return {
    applied: newlyApplied,
    totalApplied: appliedSet.size + newlyApplied.length,
  };
}
