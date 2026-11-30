-- Version 0000: Initial v0.1 schema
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
);
