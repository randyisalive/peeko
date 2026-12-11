ALTER TABLE transactions ADD COLUMN IF NOT EXISTS refund_of_transaction_id integer REFERENCES transactions(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS transactions_refund_of_idx ON transactions(refund_of_transaction_id);
