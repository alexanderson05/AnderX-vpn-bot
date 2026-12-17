ALTER TABLE users ADD COLUMN app_verified INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS processed_updates (
  update_id INTEGER PRIMARY KEY,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS app_verification_codes (
  user_id INTEGER PRIMARY KEY,
  code_hmac TEXT NOT NULL,
  challenge_id TEXT,
  intended_username TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  issued_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  cooldown_until INTEGER NOT NULL,
  consumed_at INTEGER,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS app_code_audit_outbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_key TEXT NOT NULL UNIQUE,
  event_type TEXT NOT NULL,
  user_ref TEXT NOT NULL,
  code_ref TEXT,
  message_text TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at INTEGER NOT NULL,
  next_retry_at INTEGER NOT NULL DEFAULT 0,
  sent_at INTEGER
);

CREATE INDEX IF NOT EXISTS idx_audit_outbox_pending ON app_code_audit_outbox(status, next_retry_at);
