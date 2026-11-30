-- Version 0003: Phase 5 & Phase 6 tables and columns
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
ALTER TABLE net_worth_snapshots ADD COLUMN monthly_expenses INTEGER NOT NULL DEFAULT 0;
