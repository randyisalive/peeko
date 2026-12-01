CREATE TABLE IF NOT EXISTS "feature_requests" (
  "id" serial PRIMARY KEY,
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "requester_email" text NOT NULL DEFAULT '',
  "requester_name" text NOT NULL DEFAULT '',
  "title" text NOT NULL,
  "area" text NOT NULL DEFAULT 'general',
  "priority" text NOT NULL DEFAULT 'nice_to_have',
  "use_case" text NOT NULL,
  "page_path" text NOT NULL DEFAULT '',
  "app_version" text NOT NULL DEFAULT '',
  "status" text NOT NULL DEFAULT 'submitted',
  "admin_notes" text NOT NULL DEFAULT '',
  "created_at" text NOT NULL,
  "updated_at" text NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_feature_requests_user_id" ON "feature_requests" ("user_id");
CREATE INDEX IF NOT EXISTS "idx_feature_requests_status_created" ON "feature_requests" ("status", "created_at");
