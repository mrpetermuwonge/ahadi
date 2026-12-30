-- v1.36: organizers, committee and staff log in with email and password. An emailed code is still needed the first
-- time, on a new device, after a few idle days (setting login_idle_days) and to choose a new password.

-- bcrypt runs inside PostgreSQL. The embedded database has no pgcrypto; there the app hashes by itself.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pgcrypto') THEN
    CREATE EXTENSION IF NOT EXISTS pgcrypto;
  END IF;
END $$;

-- Kept apart from users, so a list or export of accounts can never include it.
CREATE TABLE user_passwords (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Browsers where this account proved its email with a code (cookie, hash only).
CREATE TABLE trusted_devices (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  verified_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX trusted_devices_user_idx ON trusted_devices(user_id);

ALTER TABLE sessions ADD COLUMN last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now();
-- When this login proved the email (code or Google). Empty for a login with only a password.
ALTER TABLE sessions ADD COLUMN proven_at TIMESTAMPTZ;
ALTER TABLE sessions ADD COLUMN device_hash TEXT;
