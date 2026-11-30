-- Version 0004: Dynamic recurring monthly payment rules
ALTER TABLE recurring_transactions ADD COLUMN date_rule TEXT NOT NULL DEFAULT 'fixed_day';
ALTER TABLE recurring_transactions ADD COLUMN business_day_offset INTEGER NOT NULL DEFAULT 2;
