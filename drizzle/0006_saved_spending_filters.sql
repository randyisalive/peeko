CREATE TABLE IF NOT EXISTS saved_spending_filters (
  id serial PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  profile_id integer NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  name text NOT NULL,
  filters jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS saved_spending_filters_scope_idx ON saved_spending_filters(user_id, profile_id);
