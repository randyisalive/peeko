ALTER TABLE "settings" ADD COLUMN IF NOT EXISTS "daily_spending_enabled" boolean NOT NULL DEFAULT true;
