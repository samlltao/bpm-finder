CREATE TABLE readings (
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  bpm REAL NOT NULL CHECK(bpm > 0),
  key TEXT,
  tempo_mode TEXT NOT NULL CHECK(tempo_mode IN ('half', 'original', 'double')),
  start_ms INTEGER NOT NULL CHECK(start_ms >= 0),
  end_ms INTEGER NOT NULL CHECK(end_ms > start_ms),
  created_at INTEGER NOT NULL,
  PRIMARY KEY(account_id, id)
);
CREATE INDEX readings_account_order ON readings(account_id, created_at DESC, id DESC);

CREATE TABLE batches (
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  batch_id TEXT NOT NULL,
  file_count INTEGER NOT NULL CHECK(file_count BETWEEN 1 AND 500),
  expires_at INTEGER NOT NULL,
  PRIMARY KEY(account_id, batch_id)
);
CREATE INDEX batches_expiration ON batches(expires_at);

CREATE TABLE batch_exports (
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  export_request_id TEXT NOT NULL,
  batch_id TEXT NOT NULL,
  month_utc TEXT NOT NULL,
  authorized_at INTEGER NOT NULL,
  PRIMARY KEY(account_id, export_request_id)
);
CREATE INDEX batch_exports_account_month ON batch_exports(account_id, month_utc);
CREATE INDEX batch_exports_authorized_at ON batch_exports(authorized_at);

-- Batch limits share the rate_limits table and expiry index from 0001_contact.sql.
