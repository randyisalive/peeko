ALTER TABLE "settings" ADD COLUMN IF NOT EXISTS "last_seen_version" text NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS "bug_reports" (
  "id" serial PRIMARY KEY,
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "reporter_email" text NOT NULL DEFAULT '',
  "reporter_name" text NOT NULL DEFAULT '',
  "title" text NOT NULL,
  "category" text NOT NULL DEFAULT 'bug',
  "severity" text NOT NULL DEFAULT 'medium',
  "description" text NOT NULL,
  "page_path" text NOT NULL DEFAULT '',
  "app_version" text NOT NULL DEFAULT '',
  "viewport" text NOT NULL DEFAULT '',
  "user_agent" text NOT NULL DEFAULT '',
  "screenshot_stored_name" text,
  "screenshot_mime_type" text,
  "screenshot_file_name" text,
  "status" text NOT NULL DEFAULT 'open',
  "admin_notes" text NOT NULL DEFAULT '',
  "created_at" text NOT NULL,
  "updated_at" text NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_bug_reports_user_id" ON "bug_reports" ("user_id");
CREATE INDEX IF NOT EXISTS "idx_bug_reports_status_created" ON "bug_reports" ("status", "created_at");
