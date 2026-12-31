import type { Db } from '../db';
import { AuthError, consumeCode, parseIdentifier, signInUser, type IdKind } from './auth';
import { openPledgerSession } from './pledgerAccess';
import { passwordProblem, setPassword, trustDevice } from './passwords';

/**
 * One login for everyone. After the code, the number decides where the person lands:
 *   - runs events (any committee role) or is an admin → organizer dashboard (30-day sign-in)
 *   - has only pledged                                 → pledger portal (short verification, no account created)
 *   - brand new                                        → organizer sign-up ("create your first event")
 * `intent: 'organizer'` (e.g. "Start an event") always signs in as an organizer.
 */
export interface NumberRoles {
  runsEvents: boolean;
  isPledger: boolean;
  isAdmin: boolean;
}

export async function rolesForPhone(db: Db, phone: string): Promise<NumberRoles> {
  const [u] = await db.query(
    `SELECT u.is_admin, (SELECT COUNT(*) FROM event_members m WHERE m.user_id=u.id)::int AS events FROM users u WHERE u.phone=$1`,
    [phone],
  );
  const [p] = await db.query(`SELECT 1 AS yes FROM pledgers WHERE phone=$1 AND deleted_at IS NULL`, [phone]);
  return {
    runsEvents: Number(u?.events ?? 0) > 0,
    isPledger: !!p,
    isAdmin: !!u?.is_admin,
  };
}

export type LoginResult =
  | { portal: 'organizer'; sessionToken: string; deviceToken: string | null; redirect: string }
  | { portal: 'pledger'; pledgerToken: string; redirect: string };

export async function smartLogin(
  db: Db,
  a: { kind: IdKind; value: string; code: string; intent: 'auto' | 'organizer'; next?: string | null; shared?: boolean; newPassword?: boolean; name?: string; password?: string },
): Promise<LoginResult> {
  const identifier = parseIdentifier(a.kind, a.value);
  // Checked before the code is used up, so the same code still works after choosing a better password.
  const problem = a.password ? passwordProblem(a.password, a.kind === 'email' ? identifier : null) : null;
  if (problem) throw new AuthError(problem);
  await consumeCode(db, identifier, a.code, 'login');
  if (a.kind === 'phone' && a.intent === 'auto') {
    const r = await rolesForPhone(db, identifier);
    if (!r.runsEvents && !r.isAdmin && r.isPledger) {
      return { portal: 'pledger', pledgerToken: await openPledgerSession(db, identifier), redirect: '/my' };
    }
  }
  const { token, userId } = await signInUser(db, a.kind, identifier, { shared: a.shared });
  const deviceToken = a.shared || a.kind !== 'email' ? null : await trustDevice(db, userId, token);
  let redirect = a.next ?? '/app';
  const name = a.name?.trim().replace(/\s+/g, ' ');
  if (name && name.length >= 2) await db.query('UPDATE users SET name=$2 WHERE id=$1 AND name IS NULL', [userId, name]);
  if (a.kind === 'email' && a.password) {
    // The code proved the email, which is all it takes to choose a password. The one just typed is the one that counts.
    await setPassword(db, { id: userId, email: identifier }, token, a.password);
  } else if (a.kind === 'email') {
    // First login, or "forgot my password": choose a password before going on.
    const [has] = await db.query('SELECT 1 AS yes FROM user_passwords WHERE user_id=$1', [userId]);
    if (!has || a.newPassword) redirect = `/app/account/password?next=${encodeURIComponent(redirect)}`;
  }
  return { portal: 'organizer', sessionToken: token, deviceToken, redirect };
}
