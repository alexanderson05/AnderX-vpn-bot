-- AnderX vpn-bot v4.0.0: representatives, menu toggles support tables,
-- broadcast live progress, service-expiry warning flag, admin message sync.
--
-- Fresh-install order: apply 0001_initial.sql, then
-- 0002_app_verification_and_audit.sql, then this file (0003_v4.sql).
-- `broadcasts` and `orders` are created by 0001, so the ALTER TABLE
-- statements below are valid on a fresh database once 0001 has run.
-- SQLite has no ALTER TABLE ... ADD COLUMN IF NOT EXISTS, so those
-- statements are plain and this migration must run exactly once
-- (the D1 migrations runner tracks that); do not re-apply it by hand
-- to a database that already has these columns.

-- Representative (reseller) applications submitted from the bot / Mini App.
CREATE TABLE IF NOT EXISTS rep_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  username TEXT,
  full_name TEXT,
  brand TEXT NOT NULL,
  contact TEXT NOT NULL,
  sales TEXT NOT NULL,
  note TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT,
  decided_by INTEGER,
  decided_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_rep_requests_status ON rep_requests(status, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS uq_rep_req_pending ON rep_requests(user_id) WHERE status = 'pending';

-- Approved representatives. New reps start with 0% discount, a daily
-- purchase cap of 20 and a bulk-buy max of 10 per order; trial taking
-- is off (limit 0) until an admin enables it.
CREATE TABLE IF NOT EXISTS reps (
  user_id INTEGER PRIMARY KEY,
  brand TEXT NOT NULL DEFAULT '',
  contact TEXT NOT NULL DEFAULT '',
  discount INTEGER NOT NULL DEFAULT 0,
  daily_limit INTEGER NOT NULL DEFAULT 20,
  bulk_max INTEGER NOT NULL DEFAULT 10,
  active INTEGER NOT NULL DEFAULT 1,
  trial_enabled INTEGER NOT NULL DEFAULT 0,
  trial_limit INTEGER NOT NULL DEFAULT 0,
  trial_period TEXT NOT NULL DEFAULT 'forever',
  created_at TEXT,
  updated_at TEXT
);

-- Trial services taken by representatives (quota accounting per period:
-- 'forever' counts all rows, 'daily'/'monthly' count the current window).
CREATE TABLE IF NOT EXISTS rep_trials (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  rep_user_id INTEGER NOT NULL,
  synthetic_id INTEGER,
  link TEXT,
  created_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_rep_trials_rep ON rep_trials(rep_user_id, created_at);

-- Copies of admin decision messages (order/topup/verify/rep-request/ticket)
-- sent to each admin, so the other copies can be edited with the outcome
-- once one admin decides. `k` groups the copies of one decision, `txt`/`cap`
-- keep the original text/caption, `ts` is a Unix timestamp used to prune
-- rows older than 7 days.
CREATE TABLE IF NOT EXISTS admin_msgs (
  k TEXT NOT NULL,
  chat_id INTEGER NOT NULL,
  message_id INTEGER NOT NULL,
  kind TEXT,
  body TEXT,
  is_caption INTEGER NOT NULL DEFAULT 0,
  kb TEXT,
  ts INTEGER NOT NULL,
  PRIMARY KEY (k, chat_id, message_id)
);

CREATE INDEX IF NOT EXISTS idx_admin_msgs_ts ON admin_msgs(ts);

-- Live broadcast progress message (edited after every chunk).
ALTER TABLE broadcasts ADD COLUMN prog_chat_id INTEGER;
ALTER TABLE broadcasts ADD COLUMN prog_msg_id INTEGER;

-- Set once the ~6h-before-expiry warning has been sent for a service.
ALTER TABLE orders ADD COLUMN expiry_warned INTEGER NOT NULL DEFAULT 0;
