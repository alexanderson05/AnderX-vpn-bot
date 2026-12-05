-- Schema for a fresh D1 database. Built-in Worker defaults seed the starter categories.

CREATE TABLE admin_perms (user_id INTEGER NOT NULL, perm TEXT NOT NULL, PRIMARY KEY (user_id, perm));

CREATE TABLE broadcasts (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, content TEXT, from_chat_id INTEGER, from_message_id INTEGER, total INTEGER NOT NULL DEFAULT 0, sent INTEGER NOT NULL DEFAULT 0, failed INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'draft', created_at TEXT, created_by INTEGER, last_user_id INTEGER NOT NULL DEFAULT 0, lock_until INTEGER NOT NULL DEFAULT 0, errors TEXT, retry_ids TEXT, updated_at TEXT);

CREATE TABLE categories (id INTEGER PRIMARY KEY AUTOINCREMENT, key TEXT NOT NULL UNIQUE, name TEXT NOT NULL, descr TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', sort INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1);

CREATE TABLE coupon_uses (order_id TEXT PRIMARY KEY, code TEXT NOT NULL, user_id INTEGER NOT NULL, discount INTEGER NOT NULL, created_at TEXT);

CREATE TABLE coupons (id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT NOT NULL UNIQUE, kind TEXT NOT NULL, value INTEGER NOT NULL, max_uses INTEGER NOT NULL DEFAULT 0, expires_at TEXT, active INTEGER NOT NULL DEFAULT 1, created_at TEXT);

CREATE TABLE orders (order_id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, username TEXT, full_name TEXT, plan_id INTEGER, plan_name TEXT, plan_details TEXT, price TEXT, status TEXT NOT NULL, receipt_uid TEXT, created_at TEXT, decided_by INTEGER, decided_at TEXT, subscription_link TEXT, price_amount INTEGER, delivered_at TEXT, hidden INTEGER NOT NULL DEFAULT 0, receipt_fid TEXT, wallet_paid INTEGER NOT NULL DEFAULT 0, coupon TEXT, expires_at TEXT, pay_method TEXT, pay_coin TEXT, pay_amount TEXT, pay_quote_at TEXT, txid TEXT);

CREATE TABLE panels (id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT NOT NULL, name TEXT NOT NULL, base_url TEXT NOT NULL, username TEXT NOT NULL, password TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, created_at TEXT, group_ids TEXT);

CREATE TABLE plans (plan_id INTEGER PRIMARY KEY AUTOINCREMENT, category TEXT NOT NULL, gb INTEGER NOT NULL, price INTEGER NOT NULL, active INTEGER NOT NULL DEFAULT 1, is_best INTEGER NOT NULL DEFAULT 0, is_popular INTEGER NOT NULL DEFAULT 0, days INTEGER NOT NULL DEFAULT 0, unlimited INTEGER NOT NULL DEFAULT 0, delivery TEXT NOT NULL DEFAULT 'stock', panel_id INTEGER, panel_groups TEXT);

CREATE TABLE ref_earnings (id INTEGER PRIMARY KEY AUTOINCREMENT, order_id TEXT NOT NULL UNIQUE, referrer_id INTEGER NOT NULL, buyer_id INTEGER NOT NULL, amount INTEGER NOT NULL, created_at TEXT);

CREATE TABLE referrals (user_id INTEGER PRIMARY KEY, referrer_id INTEGER NOT NULL, created_at TEXT);

CREATE TABLE rl (k TEXT PRIMARY KEY, n INTEGER NOT NULL, reset INTEGER NOT NULL);

CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);

CREATE TABLE stock (id INTEGER PRIMARY KEY AUTOINCREMENT, plan_id INTEGER NOT NULL, link TEXT NOT NULL UNIQUE, status TEXT NOT NULL DEFAULT 'free', order_id TEXT, user_id INTEGER, sold_at TEXT, created_at TEXT);

CREATE TABLE ticket_messages (id INTEGER PRIMARY KEY AUTOINCREMENT, ticket_id TEXT NOT NULL, sender TEXT NOT NULL, text TEXT NOT NULL, created_at TEXT);

CREATE TABLE tickets (ticket_id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, username TEXT, full_name TEXT, subject TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', created_at TEXT, updated_at TEXT);

CREATE TABLE topups (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, amount INTEGER NOT NULL, status TEXT NOT NULL, receipt_uid TEXT, receipt_fid TEXT, created_at TEXT, decided_by INTEGER, decided_at TEXT);

CREATE TABLE trials (user_id INTEGER PRIMARY KEY, stock_id INTEGER NOT NULL, username TEXT, full_name TEXT, created_at TEXT, link TEXT);

CREATE TABLE user_state (user_id INTEGER PRIMARY KEY, kind TEXT NOT NULL, payload TEXT, created_at TEXT);

CREATE TABLE users (user_id INTEGER PRIMARY KEY, ref_code TEXT UNIQUE, created_at TEXT, balance INTEGER NOT NULL DEFAULT 0, earned INTEGER NOT NULL DEFAULT 0, full_name TEXT, username TEXT, phone TEXT, verified INTEGER NOT NULL DEFAULT 0, verify_status TEXT, verify_ticket TEXT, banned INTEGER NOT NULL DEFAULT 0, card_override INTEGER NOT NULL DEFAULT 0, deleted INTEGER NOT NULL DEFAULT 0, pay_card TEXT, card_owner TEXT, bc_blocked INTEGER NOT NULL DEFAULT 0);

CREATE TABLE withdrawals (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, amount INTEGER NOT NULL, dest TEXT, status TEXT NOT NULL DEFAULT 'pending', created_at TEXT, decided_by INTEGER, decided_at TEXT);

CREATE INDEX idx_cu_code ON coupon_uses(code);

CREATE INDEX idx_earn_ref ON ref_earnings(referrer_id);

CREATE INDEX idx_orders_status ON orders(status, created_at);

CREATE INDEX idx_orders_user ON orders(user_id, status);

CREATE INDEX idx_ref_referrer ON referrals(referrer_id);

CREATE INDEX idx_stock_plan ON stock(plan_id, status);

CREATE INDEX idx_tickets_user ON tickets(user_id, status);

CREATE INDEX idx_tm_ticket ON ticket_messages(ticket_id, id);

CREATE INDEX idx_topups_status ON topups(status, user_id);

CREATE UNIQUE INDEX uq_orders_receipt ON orders(receipt_uid) WHERE receipt_uid IS NOT NULL;
