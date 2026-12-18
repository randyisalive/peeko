ALTER TABLE "monthly_plans" ADD COLUMN IF NOT EXISTS "planned_loan_installment_minor" bigint NOT NULL DEFAULT 0;
ALTER TABLE "monthly_plans" ADD COLUMN IF NOT EXISTS "planned_loan_name" text NOT NULL DEFAULT '';
