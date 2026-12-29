import type { Db } from '../db';
import { APP_URL } from '../config';
import { audit } from '../audit';
import { newId, randomId, sha256 } from '../ids';
import { normalizePhone } from '../phone';
import { withinLimit } from '../limits';
import { confirmPledge, disputePledge } from './committeePledges';
import { addTask } from './messageTasks';
import { PledgeError } from './pledges';

/**
 * Is the WhatsApp number on a pledge really that person's? Anyone can type any number, so the organizer sends a
 * confirm link TO the number, and only the button on that page answers it (WhatsApp opens links to make previews,
 * so opening one must never change anything). It is a different link from the private pledge link: the person who
 * filled in the form is never shown it. Only its hash is stored.
 */
const CONFIRM_DAYS = 30;

export async function newConfirmLink(db: Db, pledgeId: string, actor: string | null): Promise<string> {
  const token = randomId(32);
  await db.query(
    `INSERT INTO pledge_confirm_links(token_hash, pledge_id, created_by, expires_at) VALUES ($1,$2,$3, now() + interval '${CONFIRM_DAYS} days')`,
    [sha256(token), pledgeId, actor]);
  return `${APP_URL()}/c/${token}`;
}

export type ConfirmState = 'ask' | 'confirmed' | 'disputed' | 'expired';

export async function confirmView(db: Db, token: string) {
  const [r] = await db.query(
    `SELECT l.used_at, l.expires_at, p.id, p.amount, p.currency, p.display_name, p.source, p.confirmed_at, p.disputed_at, p.access_token, e.title, e.type, e.slug
       FROM pledge_confirm_links l JOIN pledges p ON p.id=l.pledge_id JOIN events e ON e.id=p.event_id
       JOIN pledgers pl ON pl.id=p.pledger_id WHERE l.token_hash=$1 AND pl.deleted_at IS NULL`,
    [sha256(token)]);
  if (!r) return null;
  const state: ConfirmState = r.disputed_at ? 'disputed' : new Date(r.expires_at) < new Date() ? 'expired' : r.confirmed_at ? 'confirmed' : 'ask';
  return { state, pledge: r };
}

/** "Yes, this is my pledge" / "This is not me". Pressing twice is harmless. */
export async function answerConfirm(db: Db, token: string, yes: boolean): Promise<{ state: ConfirmState; pledgeToken: string | null; pledgeId: string }> {
  const v = await confirmView(db, token);
  if (!v) throw new PledgeError('not_found');
  if (v.state === 'expired') throw new PledgeError('link_expired');
  if (v.state === 'ask' || (v.state === 'confirmed' && !yes)) {
    if (yes) await confirmPledge(db, v.pledge.id, { via: 'link', actor: null });
    else await disputePledge(db, v.pledge.id, 'link');
    await db.query(`UPDATE pledge_confirm_links SET used_at=COALESCE(used_at, now()) WHERE pledge_id=$1`, [v.pledge.id]);
  }
  const after = (await confirmView(db, token))!;
  return { state: after.state, pledgeToken: after.state === 'confirmed' ? after.pledge.access_token : null, pledgeId: v.pledge.id };
}

/** The organizer or treasurer knows the person and confirms by hand; their name stays on the record. */
export async function confirmByCommittee(db: Db, eventId: string, pledgeId: string, actor: string) {
  const [p] = await db.query('SELECT id FROM pledges WHERE id=$1 AND event_id=$2 AND disputed_at IS NULL', [pledgeId, eventId]);
  if (!p) throw new PledgeError('not_found');
  await confirmPledge(db, pledgeId, { via: 'committee', actor });
}

/** A private link was shared with the wrong person: the old one stops working and a task to send the new one appears. */
export async function replacePledgeLink(db: Db, eventId: string, pledgeId: string, actor: string) {
  const rows = await db.query(`UPDATE pledges SET access_token=$3 WHERE id=$1 AND event_id=$2 AND disputed_at IS NULL RETURNING id`, [pledgeId, eventId, randomId(24)]);
  if (!rows[0]) throw new PledgeError('not_found');
  await audit(db, { actor, action: 'pledge.link_replaced', entityType: 'pledge', entityId: pledgeId, eventId });
  await addTask(db, { eventId, pledgeId, kind: 'link', key: `link:${pledgeId}:${newId('r')}` });
}

/**
 * "Ask for my link": the organizer gets a task to send it to the number. The caller always answers the same thing,
 * whether the number is known or not, so nobody can find out who pledged. At most 2 requests a day per number.
 */
export async function askForLink(db: Db, rawPhone: string) {
  const phone = normalizePhone(rawPhone);
  if (!phone) throw new PledgeError('invalid_phone');
  if (!(await withinLimit(db, 'ask_link', phone, 2, 86400))) return;
  const rows = await db.query(
    `SELECT p.id, p.event_id FROM pledges p JOIN pledgers pl ON pl.id=p.pledger_id JOIN events e ON e.id=p.event_id
      WHERE pl.phone=$1 AND p.disputed_at IS NULL AND e.status='active' AND NOT e.frozen ORDER BY p.created_at DESC LIMIT 10`, [phone]);
  const day = new Date().toISOString().slice(0, 10);
  for (const p of rows) await addTask(db, { eventId: p.event_id, pledgeId: p.id, kind: 'link', key: `link:${p.id}:${day}` });
}

