-- Canonical provider subscription records. Only verified billing reconciliation writes these rows.
CREATE TABLE subscriptions (
  provider_subscription_id TEXT PRIMARY KEY NOT NULL,
  provider_customer_id TEXT NOT NULL,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  provider_price_id TEXT NOT NULL,
  tier_id TEXT NOT NULL CHECK(tier_id IN ('plus', 'plus-year')),
  status TEXT NOT NULL,
  current_period_end INTEGER NOT NULL
);
CREATE INDEX subscriptions_account_access ON subscriptions(account_id, status, current_period_end);
