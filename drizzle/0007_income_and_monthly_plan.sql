ALTER TABLE "settings" ADD COLUMN IF NOT EXISTS "income_recognition_mode" text NOT NULL DEFAULT 'planned';
ALTER TABLE "settings" ADD COLUMN IF NOT EXISTS "income_surplus_behavior" text NOT NULL DEFAULT 'savings';
ALTER TABLE "recurring_transactions" ADD COLUMN IF NOT EXISTS "profile_id" integer NOT NULL DEFAULT 1;
ALTER TABLE "recurring_transactions" ADD COLUMN IF NOT EXISTS "is_primary_income" boolean NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS "monthly_plans" (
  "id" serial PRIMARY KEY,
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "profile_id" integer NOT NULL DEFAULT 1,
  "month" text NOT NULL,
  "expected_income_override" bigint,
  "buffer_minor" bigint NOT NULL DEFAULT 0,
  "extra_savings_minor" bigint NOT NULL DEFAULT 0,
  "extra_debt_minor" bigint NOT NULL DEFAULT 0,
  "notes" text NOT NULL DEFAULT '',
  "created_at" text NOT NULL,
  "updated_at" text NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "monthly_plans_user_profile_month_idx" ON "monthly_plans" ("user_id", "profile_id", "month");
