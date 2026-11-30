-- Version 0002: Phase 3 & Phase 4 tables and columns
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
ALTER TABLE settings ADD COLUMN lock_secret TEXT NOT NULL DEFAULT '';
