-- Version 0001: Phase 1 & Phase 2 tables and columns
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
ALTER TABLE transactions ADD COLUMN is_tax_deductible INTEGER NOT NULL DEFAULT 0;
