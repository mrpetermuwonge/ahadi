import type { Db } from '../db';
import { APP_URL } from '../config';
import { audit } from '../audit';
import { newId, randomId, sha256 } from '../ids';
import { emailPeople } from './committeeAlerts';
import { EventError } from './events';

/**
 * Committee invites by private link. The organizer sends the link, the person logs in with their own email, and
 * then the organizer approves the exact email they see. Until that approval the link gives no access at all, so a
 * forwarded link is harmless. Each link works once, for 7 days. Only its hash is stored.
 */
const INVITE_DAYS = 7;
export type InviteRole = 'treasurer' | 'viewer';

export async function createInvite(db: Db, eventId: string, actor: string, rawName: string, role: InviteRole) {
  const name = rawName.replace(/\s+/g, ' ').trim();
  if (name.length < 2 || name.length > 60) throw new EventError('invalid_name');
  const [{ n }] = await db.query<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM member_invites WHERE event_id=$1 AND approved_at IS NULL AND cancelled_at IS NULL AND expires_at > now()`, [eventId]);
  if (n >= 20) throw new EventError('too_many_invites');
  const token = randomId(32);
  const id = newId('inv');
  await db.query(
    `INSERT INTO member_invites(id, event_id, name, role, token_hash, invited_by, expires_at) VALUES ($1,$2,$3,$4,$5,$6, now() + interval '${INVITE_DAYS} days')`,
    [id, eventId, name, role, sha256(token), actor]);
  await audit(db, { actor, action: 'member.invited', entityType: 'member_invite', entityId: id, eventId, details: { role, name } });
  // The link is shown to the organizer now and never again: a lost one is replaced, not looked up.
  return { id, name, role, link: `${APP_URL()}/join/${token}` };
}

export async function cancelInvite(db: Db, eventId: string, actor: string, inviteId: string) {
  const rows = await db.query(`UPDATE member_invites SET cancelled_at=now() WHERE id=$1 AND event_id=$2 AND approved_at IS NULL AND cancelled_at IS NULL RETURNING id`, [inviteId, eventId]);
  if (!rows[0]) throw new EventError('not_found');
  await audit(db, { actor, action: 'member.invite_cancelled', entityType: 'member_invite', entityId: inviteId, eventId });
}

export async function replaceInvite(db: Db, eventId: string, actor: string, inviteId: string) {
  const [i] = await db.query('SELECT name, role FROM member_invites WHERE id=$1 AND event_id=$2', [inviteId, eventId]);
  if (!i) throw new EventError('not_found');
  await cancelInvite(db, eventId, actor, inviteId);
  return createInvite(db, eventId, actor, i.name, i.role);
}

export async function eventInvites(db: Db, eventId: string) {
  return db.query(
    `SELECT i.id, i.name, i.role, i.claimed_at, i.expires_at, i.expires_at < now() AS expired, u.email AS claimed_email, u.name AS claimed_name
       FROM member_invites i LEFT JOIN users u ON u.id=i.claimed_by
      WHERE i.event_id=$1 AND i.approved_at IS NULL AND i.cancelled_at IS NULL AND i.created_at > now() - interval '30 days'
      ORDER BY i.claimed_at IS NULL, i.created_at DESC`, [eventId]);
}

export type InviteState = 'open' | 'waiting' | 'approved' | 'gone';

/** What the person who opened the link sees. `gone` covers wrong, used, cancelled and expired links alike. */
export async function inviteView(db: Db, token: string, userId: string | null): Promise<{ state: InviteState; event?: string; eventId?: string; role?: InviteRole; inviter?: string | null }> {
  const [i] = await db.query(
    `SELECT i.*, e.title, u.name AS inviter FROM member_invites i JOIN events e ON e.id=i.event_id LEFT JOIN users u ON u.id=i.invited_by WHERE i.token_hash=$1`, [sha256(token)]);
  if (!i || i.cancelled_at) return { state: 'gone' };
  const info = { event: i.title, eventId: i.event_id, role: i.role as InviteRole, inviter: i.inviter };
  if (i.claimed_by) {
    if (i.claimed_by !== userId) return { state: 'gone' };
    return { state: i.approved_at ? 'approved' : 'waiting', ...info };
  }
  return new Date(i.expires_at) < new Date() ? { state: 'gone' } : { state: 'open', ...info };
}

export async function claimInvite(db: Db, token: string, user: { id: string; name: string | null; email: string | null }) {
  if (!user.email) throw new EventError('email_needed');
  const view = await inviteView(db, token, user.id);
  if (view.state === 'waiting' || view.state === 'approved') return view;
  if (view.state === 'gone') throw new EventError('invite_gone');
  const [m] = await db.query('SELECT role FROM event_members WHERE event_id=$1 AND user_id=$2', [view.eventId, user.id]);
  if (m) throw new EventError('already_member');
  const [row] = await db.query(
    `UPDATE member_invites SET claimed_by=$2, claimed_at=now() WHERE token_hash=$1 AND claimed_by IS NULL AND cancelled_at IS NULL AND expires_at > now() RETURNING id, event_id, invited_by, role`,
    [sha256(token), user.id]);
  if (!row) throw new EventError('invite_gone');
  await audit(db, { actor: user.id, action: 'member.invite_claimed', entityType: 'member_invite', entityId: row.id, eventId: row.event_id });
  await emailPeople(db, [row.invited_by], `Ahadi: ${user.name ?? user.email} wants to join your committee`,
    `${user.name ?? ''} (${user.email}) opened your invitation to ${view.event} and is waiting for your approval.`, `/app/e/${row.event_id}/committee`);
  return inviteView(db, token, user.id);
}

/** Access starts here, and only here. */
export async function approveInvite(db: Db, eventId: string, actor: string, inviteId: string) {
  const r = await db.tx(async (q) => {
    const [i] = await q.query(`SELECT * FROM member_invites WHERE id=$1 AND event_id=$2 FOR UPDATE`, [inviteId, eventId]);
    if (!i || !i.claimed_by || i.approved_at || i.cancelled_at) throw new EventError('not_found');
    const [cur] = await q.query('SELECT role FROM event_members WHERE event_id=$1 AND user_id=$2', [eventId, i.claimed_by]);
    if (cur?.role === 'owner') throw new EventError('cannot_change_owner');
    await q.query(
      `INSERT INTO event_members(event_id, user_id, role, added_by) VALUES ($1,$2,$3,$4) ON CONFLICT (event_id, user_id) DO UPDATE SET role=EXCLUDED.role`,
      [eventId, i.claimed_by, i.role, actor]);
    await q.query('UPDATE member_invites SET approved_at=now() WHERE id=$1', [inviteId]);
    await audit(q, { actor, action: 'member.invite_approved', entityType: 'user', entityId: i.claimed_by, eventId, details: { role: i.role, invite: inviteId } });
    const [e] = await q.query('SELECT title FROM events WHERE id=$1', [eventId]);
    return { userId: i.claimed_by as string, title: e.title as string };
  });
  await emailPeople(db, [r.userId], `Ahadi: you joined ${r.title}`, `You are now on the committee of ${r.title}.`, `/app/e/${eventId}`);
}
