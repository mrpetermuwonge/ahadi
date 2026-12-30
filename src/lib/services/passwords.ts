import type { Db } from '../db';
import { randomId, sha256 } from '../ids';
import { audit } from '../audit';
import { withinLimit } from '../limits';
import { reportError } from '../monitor';
import { getSettings } from '../settings';
import { checkPassword, hashPassword } from '../passwordHash';
import { AuthError, createSession, normalizeEmail, requestCode, type Channel } from './auth';
import { canSendOptionalEmail } from './emailQuota';
import { emailOne } from './committeeAlerts';

/**
 * Email and password login. The password alone is enough only on a browser where this account proved its email with a
 * code and that was used within the last few days (setting login_idle_days). Otherwise a right password is followed by
 * an emailed code. A code can always replace a forgotten password, because it proves the email address.
 */
export const DEVICE_TRUST_DAYS = 30; // however often it is used, a browser needs a code at least this often
export const PASSWORD_MIN = 8;
const PASSWORD_MAX = 128;
const PROOF_MINUTES = 15;

/** Remember this browser after a code or Google login. Never on "This is a shared phone". Returns the cookie value. */
export async function trustDevice(db: Db, userId: string, sessionToken: string): Promise<string> {
  const token = randomId(40);
  await db.query('INSERT INTO trusted_devices(token_hash, user_id) VALUES ($1,$2)', [sha256(token), userId]);
  await db.query('UPDATE sessions SET device_hash=$2 WHERE token_hash=$1', [sha256(sessionToken), sha256(token)]);
  return token;
}

export type PasswordLogin =
  | { token: string }
  | { codeSent: true; identifier: string; channel: Channel; devCode?: string };

export async function loginWithPassword(
  db: Db,
  a: { email: string; password: string; shared?: boolean; locale?: string; ip?: string; device?: string | null },
): Promise<PasswordLogin> {
  const email = normalizeEmail(a.email);
  if (!email) throw new AuthError('invalid_email');
  // Counted apart from codes: someone guessing passwords can never stop the owner from using an emailed code.
  if (a.ip && a.ip !== 'local' && !(await withinLimit(db, 'password_ip', a.ip, 60, 3600))) throw new AuthError('too_many_passwords');
  if (!(await withinLimit(db, 'password_email', email, 10, 900))) throw new AuthError('too_many_passwords');
  const [u] = await db.query(
    `SELECT u.id, u.suspended_at, p.hash FROM users u LEFT JOIN user_passwords p ON p.user_id=u.id WHERE u.email=$1`, [email]);
  // One answer for "no such account", "no password yet" and "wrong password".
  if (!(await checkPassword(db, a.password.slice(0, PASSWORD_MAX), u?.hash))) throw new AuthError('wrong_login');
  if (u!.suspended_at) throw new AuthError('account_suspended');

  const device = a.device && !a.shared ? sha256(a.device) : null;
  if (device) {
    const idle = await idleDays(db);
    const [known] = await db.query(
      `UPDATE trusted_devices SET last_seen_at=now() WHERE token_hash=$1 AND user_id=$2
          AND last_seen_at > now() - make_interval(days => $3::int) AND verified_at > now() - interval '${DEVICE_TRUST_DAYS} days' RETURNING 1 AS yes`,
      [device, u!.id, idle]);
    if (known) {
      const token = await createSession(db, u!.id);
      await db.query('UPDATE sessions SET device_hash=$2 WHERE token_hash=$1', [sha256(token), device]);
      return { token };
    }
  }
  const r = await requestCode(db, { kind: 'email', value: email, locale: a.locale, ip: a.ip });
  return { codeSent: true, ...r };
}

export async function idleDays(db: Db) {
  const n = Math.round(Number((await getSettings(db)).login_idle_days));
  return Math.min(30, Math.max(1, Number.isFinite(n) ? n : 3));
}

const COMMON = ['password', 'passw0rd', '12345678', '123456789', '1234567890', '87654321', 'qwertyui', 'qwerty123', 'iloveyou', 'abcd1234', 'abc12345', '11111111', '00000000', 'uganda256', 'kampala256', 'password1', 'password123', 'welcome1', 'admin123', 'administrator'];
export function passwordProblem(password: string, email: string | null): 'password_short' | 'password_long' | 'password_easy' | null {
  if ([...password].length < PASSWORD_MIN) return 'password_short';
  if (password.length > PASSWORD_MAX) return 'password_long';
  const p = password.toLowerCase();
  const name = (email ?? '').split('@')[0]!.toLowerCase();
  const plain = p.replace(/[^a-z0-9]/g, '');
  if (COMMON.includes(p) || new Set(p).size < 4 || /^(ahadi|ahadipledges)\d*$/.test(plain)) return 'password_easy';
  if (name.length >= 4 && (p === email || plain.replace(/\d+$/, '') === name.replace(/[^a-z0-9]/g, '').replace(/\d+$/, ''))) return 'password_easy';
  return null;
}

/**
 * Choose or change the password of the logged-in account. The email must have been proven in this login a moment ago
 * (or with a fresh "Confirm it's you" code), so a phone left open is not enough. Every other login ends.
 */
export async function setPassword(db: Db, user: { id: string; email: string | null }, sessionToken: string, password: string) {
  if (!user.email) throw new AuthError('step_up_unavailable');
  const [s] = await db.query(
    `SELECT device_hash FROM sessions WHERE token_hash=$1 AND user_id=$2
        AND (proven_at > now() - interval '${PROOF_MINUTES} minutes' OR stepped_up_at > now() - interval '10 minutes')`,
    [sha256(sessionToken), user.id]);
  if (!s) throw new AuthError('step_up_required');
  const problem = passwordProblem(password, user.email);
  if (problem) throw new AuthError(problem);
  const hash = await hashPassword(db, password);
  const changed = await db.tx(async (q) => {
    const [old] = await q.query('SELECT 1 AS yes FROM user_passwords WHERE user_id=$1', [user.id]);
    await q.query(
      `INSERT INTO user_passwords(user_id, hash) VALUES ($1,$2) ON CONFLICT (user_id) DO UPDATE SET hash=EXCLUDED.hash, updated_at=now()`, [user.id, hash]);
    await q.query('DELETE FROM sessions WHERE user_id=$1 AND token_hash<>$2', [user.id, sha256(sessionToken)]);
    await q.query('DELETE FROM trusted_devices WHERE user_id=$1 AND token_hash IS DISTINCT FROM $2', [user.id, s.device_hash]);
    await audit(q, { actor: user.id, action: old ? 'auth.password_changed' : 'auth.password_set', entityType: 'user', entityId: user.id });
    return !!old;
  });
  if (changed) {
    try {
      if (await canSendOptionalEmail(db)) {
        await emailOne(db, user.email, 'Your Ahadi password was changed', 'The password of your Ahadi account was just changed. If this was not you, choose a new password with "Email me a code" on the login page and contact Ahadi.', '/login');
      }
    } catch (e) { reportError(e, 'password notice'); }
  }
  return { changed };
}
