-- v1.33: organizers, committee and staff log in by email; pledgers use a private link; WhatsApp messages are
-- sent by hand from a to-do list (PHONE_MESSAGES=manual).

-- ---------- Pledges: is the phone number really theirs? ----------
-- needs_confirm is true only for pledges people make themselves from this version on; older pledges keep counting.
ALTER TABLE pledges ADD COLUMN needs_confirm BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE pledges ADD COLUMN confirmed_via TEXT;
ALTER TABLE pledges ADD COLUMN confirmed_by TEXT REFERENCES users(id);
-- "Reply STOP": the organizer pressed Stop reminders for this pledge.
ALTER TABLE pledges ADD COLUMN reminders_stopped_at TIMESTAMPTZ;
-- One key per filled-in form, so a resend after a dropped connection returns the same pledge.
ALTER TABLE pledges ADD COLUMN request_key TEXT;
CREATE UNIQUE INDEX pledges_request_key_idx ON pledges(request_key) WHERE request_key IS NOT NULL;

-- The link the organizer sends to the number itself. Only its hash is stored.
CREATE TABLE pledge_confirm_links (
  token_hash TEXT PRIMARY KEY,
  pledge_id TEXT NOT NULL REFERENCES pledges(id),
  created_by TEXT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ
);
CREATE INDEX pledge_confirm_links_pledge_idx ON pledge_confirm_links(pledge_id);

-- "My pledges" on the phone that made them (secure cookie, hash only).
CREATE TABLE pledger_saved (
  device_hash TEXT NOT NULL,
  pledge_id TEXT NOT NULL REFERENCES pledges(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (device_hash, pledge_id)
);

-- ---------- Messages a person sends by hand ----------
CREATE TABLE message_tasks (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES events(id),
  pledge_id TEXT REFERENCES pledges(id),
  kind TEXT NOT NULL,
  task_key TEXT NOT NULL UNIQUE,           -- the same reason can never create two tasks
  vars JSONB NOT NULL DEFAULT '{}',
  reminder_id TEXT REFERENCES reminders(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'open',
  close_reason TEXT,
  claimed_by TEXT REFERENCES users(id),
  claimed_until TIMESTAMPTZ,
  done_by TEXT REFERENCES users(id),
  done_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT message_tasks_status_ok CHECK (status IN ('open','sent','skipped','cancelled')),
  CONSTRAINT message_tasks_kind_ok CHECK (kind IN ('welcome','recorded','link','reminder','thanks','disputed','many_unconfirmed'))
);
CREATE INDEX message_tasks_open_idx ON message_tasks(event_id, created_at) WHERE status='open';
CREATE INDEX message_tasks_pledge_idx ON message_tasks(pledge_id, done_at DESC);

-- A reminder that became a task is "queued": not sent until someone says they sent it.
ALTER TABLE reminders DROP CONSTRAINT reminders_status_ok;
ALTER TABLE reminders ADD CONSTRAINT reminders_status_ok CHECK (status IN ('scheduled','queued','sent','skipped','failed')) NOT VALID;

-- ---------- Committee invites by private link ----------
CREATE TABLE member_invites (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES events(id),
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  invited_by TEXT NOT NULL REFERENCES users(id),
  claimed_by TEXT REFERENCES users(id),
  claimed_at TIMESTAMPTZ,
  approved_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT member_invites_role_ok CHECK (role IN ('treasurer','viewer'))
);
CREATE INDEX member_invites_event_idx ON member_invites(event_id, created_at DESC);

-- ---------- Accounts ----------
-- contact_phone is what the person typed: for contact only. It is never proof and never a way to log in.
ALTER TABLE users ADD COLUMN contact_phone TEXT;
ALTER TABLE users ADD COLUMN payouts_paused_until TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN email_summary BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE users ADD COLUMN summary_sent_on DATE;
UPDATE users SET contact_phone=phone WHERE phone IS NOT NULL;
ALTER TABLE sessions ADD COLUMN shared BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE oauth_states ADD COLUMN shared BOOLEAN NOT NULL DEFAULT FALSE;

-- ---------- Withdrawals: a number is usable only after Ahadi staff checked it ----------
ALTER TABLE payout_accounts ADD COLUMN registered_name TEXT;
ALTER TABLE payout_accounts ADD COLUMN checked_by TEXT REFERENCES users(id);
ALTER TABLE payout_accounts ADD COLUMN checked_at TIMESTAMPTZ;
ALTER TABLE payout_accounts ADD COLUMN check_note TEXT;
ALTER TABLE payout_accounts ADD COLUMN rejected_at TIMESTAMPTZ;
ALTER TABLE payout_accounts ADD COLUMN usable_from TIMESTAMPTZ;
-- Numbers trusted under the old rule (a code at login) must be checked again.
UPDATE payout_accounts SET verified=false WHERE verified;

-- ---------- Limits and alerts (counted in the database: Cloudflare runs many copies of the app) ----------
CREATE TABLE request_limits (
  kind TEXT NOT NULL,
  key_hash TEXT NOT NULL,
  at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX request_limits_idx ON request_limits(kind, key_hash, at DESC);

CREATE TABLE admin_alerts (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  line TEXT NOT NULL,
  alert_key TEXT NOT NULL UNIQUE,
  path TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  emailed_at TIMESTAMPTZ
);
CREATE INDEX admin_alerts_waiting_idx ON admin_alerts(created_at) WHERE emailed_at IS NULL;
CREATE INDEX messages_log_channel_idx ON messages_log(channel, created_at DESC);
