CREATE TABLE IF NOT EXISTS auth_rate_limits (
  action TEXT NOT NULL CHECK (action IN ('start', 'callback')),
  source_hash TEXT NOT NULL,
  window INTEGER NOT NULL,
  hits INTEGER NOT NULL,
  PRIMARY KEY (action, source_hash, window)
);
CREATE INDEX IF NOT EXISTS idx_auth_rate_limits_window ON auth_rate_limits(window);
