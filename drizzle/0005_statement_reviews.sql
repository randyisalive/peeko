CREATE TABLE IF NOT EXISTS statement_reviews (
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
