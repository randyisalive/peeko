CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  google_sub TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  avatar_url TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  user_agent TEXT NOT NULL DEFAULT '',
  expires_at TIMESTAMPTZ NOT NULL,
  last_seen_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS sessions_user_id_idx ON sessions (user_id);
CREATE INDEX IF NOT EXISTS sessions_expires_at_idx ON sessions (expires_at);

CREATE TABLE IF NOT EXISTS settings (
  id SERIAL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  currency TEXT NOT NULL DEFAULT 'USD',
  theme TEXT NOT NULL DEFAULT 'system',
  emergency_fund_target_months INTEGER NOT NULL DEFAULT 6,
  needs_target_pct INTEGER NOT NULL DEFAULT 50,
  wants_target_pct INTEGER NOT NULL DEFAULT 30,
  savings_target_pct INTEGER NOT NULL DEFAULT 20,
  nine_router_base_url TEXT NOT NULL DEFAULT 'http://localhost:20128/v1',
  nine_router_api_key TEXT NOT NULL DEFAULT '',
  nine_router_model TEXT NOT NULL DEFAULT '',
  nine_router_fast_model TEXT NOT NULL DEFAULT '',
  nine_router_reasoning_model TEXT NOT NULL DEFAULT '',
  nine_router_vision_model TEXT NOT NULL DEFAULT '',
  onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
  active_profile_id INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS settings_user_id_idx ON settings (user_id);

CREATE TABLE IF NOT EXISTS profiles (
  id SERIAL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#0ea5e9',
  icon TEXT NOT NULL DEFAULT 'user',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS profiles_user_id_idx ON profiles (user_id);

CREATE TABLE IF NOT EXISTS accounts (
  id SERIAL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  balance BIGINT NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT '',
  credit_limit BIGINT NOT NULL DEFAULT 0,
  statement_closing_day INTEGER,
  payment_due_day INTEGER,
  is_liquid BOOLEAN NOT NULL DEFAULT TRUE,
  institution TEXT NOT NULL DEFAULT '',
  profile_id INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS accounts_user_id_idx ON accounts (user_id);

CREATE TABLE IF NOT EXISTS statement_reviews (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  month TEXT NOT NULL,
  currency TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  opening_balance BIGINT NOT NULL,
  closing_balance BIGINT NOT NULL,
  statement_rows JSONB NOT NULL DEFAULT '[]'::jsonb,
  completed_at TEXT,
  PRIMARY KEY (account_id, month)
);
CREATE INDEX IF NOT EXISTS statement_reviews_user_id_idx ON statement_reviews (user_id);

CREATE TABLE IF NOT EXISTS categories (
  id SERIAL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  bucket TEXT NOT NULL,
  is_fixed BOOLEAN NOT NULL DEFAULT FALSE,
  monthly_budget BIGINT NOT NULL DEFAULT 0,
  rollover_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  color TEXT NOT NULL DEFAULT '#0ea5e9',
  icon TEXT NOT NULL DEFAULT 'tag'
);
CREATE INDEX IF NOT EXISTS categories_user_id_idx ON categories (user_id);

CREATE TABLE IF NOT EXISTS loans (
  id SERIAL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  lender TEXT NOT NULL DEFAULT '',
  loan_type TEXT NOT NULL DEFAULT 'personal',
  original_principal BIGINT NOT NULL,
  current_balance BIGINT NOT NULL,
  apr DOUBLE PRECISION NOT NULL DEFAULT 0,
  minimum_payment BIGINT NOT NULL DEFAULT 0,
  due_day INTEGER NOT NULL DEFAULT 15,
  term_months INTEGER NOT NULL DEFAULT 36,
  start_date TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  profile_id INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS loans_user_id_idx ON loans (user_id);

CREATE TABLE IF NOT EXISTS savings_goals (
  id SERIAL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  target_amount BIGINT NOT NULL,
  current_amount BIGINT NOT NULL DEFAULT 0,
  target_date TEXT,
  monthly_contribution BIGINT NOT NULL DEFAULT 0,
  category TEXT NOT NULL DEFAULT 'sinking_fund',
  priority INTEGER NOT NULL DEFAULT 1,
  profile_id INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS savings_goals_user_id_idx ON savings_goals (user_id);

CREATE TABLE IF NOT EXISTS recurring_transactions (
  id SERIAL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  amount BIGINT NOT NULL,
  type TEXT NOT NULL,
  frequency TEXT NOT NULL DEFAULT 'monthly',
  day_of_month INTEGER NOT NULL DEFAULT 1,
  date_rule TEXT NOT NULL DEFAULT 'fixed_day',
  business_day_offset INTEGER NOT NULL DEFAULT 2,
  next_due_date TEXT NOT NULL,
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  account_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
  auto_post BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS recurring_transactions_user_id_idx ON recurring_transactions (user_id);

CREATE TABLE IF NOT EXISTS transactions (
  id SERIAL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  amount BIGINT NOT NULL,
  type TEXT NOT NULL,
  description TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '[]',
  is_tax_deductible BOOLEAN NOT NULL DEFAULT FALSE,
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  account_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
  to_account_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
  loan_id INTEGER REFERENCES loans(id) ON DELETE SET NULL,
  goal_id INTEGER REFERENCES savings_goals(id) ON DELETE SET NULL,
  recurring_id INTEGER REFERENCES recurring_transactions(id) ON DELETE SET NULL,
  profile_id INTEGER NOT NULL DEFAULT 1,
  deleted_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS transactions_user_date_idx ON transactions (user_id, date);
CREATE INDEX IF NOT EXISTS transactions_user_deleted_idx ON transactions (user_id, deleted_at);

CREATE TABLE IF NOT EXISTS transaction_splits (
  id SERIAL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  transaction_id INTEGER NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  amount BIGINT NOT NULL,
  note TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS transaction_splits_user_id_idx ON transaction_splits (user_id);
CREATE INDEX IF NOT EXISTS transaction_splits_tx_id_idx ON transaction_splits (transaction_id);

CREATE TABLE IF NOT EXISTS csv_presets (
  id SERIAL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  date_col INTEGER NOT NULL DEFAULT 0,
  desc_col INTEGER NOT NULL DEFAULT 1,
  amount_col INTEGER NOT NULL DEFAULT 2,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS csv_presets_user_id_idx ON csv_presets (user_id);

CREATE TABLE IF NOT EXISTS fx_rates (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  currency TEXT NOT NULL,
  rate_to_base DOUBLE PRECISION NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, currency)
);

CREATE TABLE IF NOT EXISTS holdings (
  id SERIAL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  account_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
  symbol TEXT NOT NULL,
  name TEXT NOT NULL,
  asset_class TEXT NOT NULL DEFAULT 'etf',
  quantity DOUBLE PRECISION NOT NULL DEFAULT 1,
  cost_basis BIGINT NOT NULL DEFAULT 0,
  market_value BIGINT NOT NULL DEFAULT 0,
  target_allocation_pct DOUBLE PRECISION NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS holdings_user_id_idx ON holdings (user_id);

CREATE TABLE IF NOT EXISTS net_worth_snapshots (
  id SERIAL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  month TEXT NOT NULL,
  total_assets BIGINT NOT NULL,
  total_liabilities BIGINT NOT NULL,
  net_worth BIGINT NOT NULL,
  savings_rate_pct DOUBLE PRECISION NOT NULL DEFAULT 0,
  monthly_income BIGINT NOT NULL DEFAULT 0,
  monthly_expenses BIGINT NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS net_worth_snapshots_user_month_idx ON net_worth_snapshots (user_id, month);

CREATE TABLE IF NOT EXISTS ai_reports (
  id SERIAL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  month TEXT NOT NULL,
  report_type TEXT NOT NULL DEFAULT 'monthly_breakdown',
  model TEXT NOT NULL DEFAULT '',
  payload_json TEXT NOT NULL,
  response_json TEXT,
  raw_markdown TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ai_reports_user_id_idx ON ai_reports (user_id);

CREATE TABLE IF NOT EXISTS ai_usage_logs (
  id SERIAL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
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
CREATE INDEX IF NOT EXISTS ai_usage_logs_user_id_idx ON ai_usage_logs (user_id);

CREATE TABLE IF NOT EXISTS sync_targets (
  id SERIAL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  target_type TEXT NOT NULL,
  endpoint_url TEXT NOT NULL DEFAULT '',
  bucket_or_path TEXT NOT NULL DEFAULT '',
  username TEXT NOT NULL DEFAULT '',
  secret TEXT NOT NULL DEFAULT '',
  encrypt_backup BOOLEAN NOT NULL DEFAULT TRUE,
  schedule TEXT NOT NULL DEFAULT 'manual',
  last_synced_at TEXT,
  last_status TEXT NOT NULL DEFAULT 'never',
  last_error TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS sync_targets_user_id_idx ON sync_targets (user_id);

CREATE TABLE IF NOT EXISTS categorization_rules (
  id SERIAL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pattern TEXT NOT NULL,
  match_type TEXT NOT NULL DEFAULT 'contains',
  tx_type TEXT NOT NULL DEFAULT 'any',
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  account_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
  tags TEXT NOT NULL DEFAULT '[]',
  priority INTEGER NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS categorization_rules_user_id_idx ON categorization_rules (user_id);

CREATE TABLE IF NOT EXISTS ious (
  id SERIAL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  person_name TEXT NOT NULL,
  direction TEXT NOT NULL DEFAULT 'owed_to_me',
  amount BIGINT NOT NULL,
  settled_amount BIGINT NOT NULL DEFAULT 0,
  description TEXT NOT NULL,
  due_date TEXT,
  status TEXT NOT NULL DEFAULT 'open',
  transaction_id INTEGER REFERENCES transactions(id) ON DELETE SET NULL,
  profile_id INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ious_user_id_idx ON ious (user_id);

CREATE TABLE IF NOT EXISTS attachments (
  id SERIAL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  profile_id INTEGER NOT NULL DEFAULT 1,
  transaction_id INTEGER REFERENCES transactions(id) ON DELETE SET NULL,
  loan_id INTEGER REFERENCES loans(id) ON DELETE SET NULL,
  file_name TEXT NOT NULL,
  stored_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes BIGINT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS attachments_user_id_idx ON attachments (user_id);

CREATE TABLE IF NOT EXISTS category_budget_overrides (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  profile_id INTEGER NOT NULL DEFAULT 1,
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  month TEXT NOT NULL,
  amount BIGINT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, profile_id, category_id, month)
);

CREATE TABLE IF NOT EXISTS alert_rules (
  id SERIAL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  profile_id INTEGER NOT NULL DEFAULT 1,
  rule_type TEXT NOT NULL,
  threshold_value BIGINT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS alert_rules_user_id_idx ON alert_rules (user_id);

CREATE TABLE IF NOT EXISTS alert_dismissals (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  alert_key TEXT NOT NULL,
  dismissed_at TEXT NOT NULL,
  PRIMARY KEY (user_id, alert_key)
);

CREATE TABLE IF NOT EXISTS webhook_targets (
  id SERIAL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  provider TEXT NOT NULL,
  url TEXT NOT NULL,
  token TEXT NOT NULL DEFAULT '',
  is_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  last_sent_at TEXT,
  last_status TEXT NOT NULL DEFAULT 'never',
  last_error TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS webhook_targets_user_id_idx ON webhook_targets (user_id);
