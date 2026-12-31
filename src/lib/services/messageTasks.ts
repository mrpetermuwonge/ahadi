import type { Db } from '../db';
import { APP_URL } from '../config';
import { audit } from '../audit';
import type { EventType } from '../eventTypes';
import { newId } from '../ids';
import { pledgeBalances, type PledgeBalance } from '../ledger';
import { renderMessage, STOP_LINE, type Stage } from '../messages';
import { formatMoney } from '../money';
import { getSettings } from '../settings';
import { formatDate, inQuietHours, localDate } from '../time';
import { EventError } from './events';
import { newConfirmLink } from './pledgeConfirm';

/**
 * THE TO-DO LIST (PHONE_MESSAGES=manual). Instead of a paid service, a person on the committee sends each message
 * from their own WhatsApp with one tap. Rules that keep it reliable:
 *  - one task per reason (task_key is unique), so a job that runs twice creates nothing twice;
 *  - nothing is recorded as sent until someone says "Yes, sent";
 *  - opening a task reserves it for 10 minutes and checks again that it still makes sense;
 *  - everything waiting for one person goes in one message.
 */
export type TaskKind = 'welcome' | 'recorded' | 'link' | 'reminder' | 'thanks' | 'disputed' | 'many_unconfirmed';
const CLAIM_MINUTES = 10;
/** Things to know, not to send. */
const INFO_KINDS: TaskKind[] = ['disputed', 'many_unconfirmed'];

export async function addTask(db: Db, a: { eventId: string; pledgeId?: string | null; kind: TaskKind; key: string; vars?: Record<string, string | number>; reminderId?: string | null }): Promise<boolean> {
  const rows = await db.query(
    `INSERT INTO message_tasks(id, event_id, pledge_id, kind, task_key, vars, reminder_id) VALUES ($1,$2,$3,$4,$5,$6,$7)
     ON CONFLICT (task_key) DO NOTHING RETURNING id`,
    [newId('mt'), a.eventId, a.pledgeId ?? null, a.kind, a.key, JSON.stringify(a.vars ?? {}), a.reminderId ?? null]);
  return rows.length > 0;
}

/** Why a waiting message should not be sent any more (null = still good). */
function whyNot(t: any, bal: PledgeBalance | undefined): string | null {
  if (t.event_status !== 'active' || t.frozen) return 'event_inactive';
  if (INFO_KINDS.includes(t.kind)) return null;
  if (t.deleted_at) return 'deleted';
  if (t.disputed_at) return 'disputed';
  if (t.kind === 'reminder') {
    if (t.opted_out || t.reminders_stopped_at) return 'opted_out';
    if (!bal || bal.balance <= 0) return 'paid';
  }
  // Answered from another message, or confirmed and given the link another way: nothing left to welcome.
  if ((t.kind === 'welcome' || t.kind === 'recorded') && t.confirmed_via === 'link') return 'confirmed';
  return null;
}

const SELECT = `SELECT t.*, p.display_name, p.access_token, p.due_date, p.confirmed_at, p.confirmed_via, p.disputed_at, p.reminders_stopped_at,
       p.amount AS pledge_amount, pl.phone, pl.locale, pl.opted_out, pl.deleted_at, e.title, e.type, e.currency, e.status AS event_status, e.frozen,
       u.name AS claimed_name
  FROM message_tasks t JOIN events e ON e.id=t.event_id
  LEFT JOIN pledges p ON p.id=t.pledge_id LEFT JOIN pledgers pl ON pl.id=p.pledger_id LEFT JOIN users u ON u.id=t.claimed_by`;

export interface TodoCard {
  id: string; // pledge id, or the task id for things that only need reading
  info: boolean;
  kinds: TaskKind[];
  name: string;
  phone: string;
  left: number;
  currency: string;
  busy: string | null; // someone else is sending it now
  count: number; // for many_unconfirmed
  since: string;
}

/** Who waits for a message. The text itself (and its confirm link) is written only when someone opens it. */
export async function todoCards(db: Db, eventId: string, userId: string): Promise<TodoCard[]> {
  const rows = await db.query(`${SELECT} WHERE t.event_id=$1 AND t.status='open' ORDER BY t.created_at, t.id LIMIT 600`, [eventId]);
  if (rows.length === 0) return [];
  const bals = await pledgeBalances(db, eventId);
  const groups = new Map<string, any[]>();
  for (const r of rows) {
    if (whyNot(r, bals.get(r.pledge_id))) continue;
    const key = INFO_KINDS.includes(r.kind) ? r.id : r.pledge_id;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  const cards: TodoCard[] = [];
  for (const [id, g] of groups) {
    const r = g[0];
    const info = INFO_KINDS.includes(r.kind);
    const claim = g.find((x) => x.claimed_by && x.claimed_by !== userId && new Date(x.claimed_until) > new Date());
    cards.push({
      id, info, kinds: [...new Set(g.map((x) => x.kind as TaskKind))], name: r.display_name ?? '', phone: r.phone ?? '',
      left: Math.max(0, bals.get(r.pledge_id)?.balance ?? 0), currency: r.currency,
      busy: claim ? claim.claimed_name ?? '…' : null, count: Number(r.vars?.count ?? 0), since: new Date(r.created_at).toISOString(),
    });
  }
  return cards;
}

/** How many things wait for this person on each of their events (send + decide). */
export async function todoCount(db: Db, eventId: string, userId: string, role: string): Promise<number> {
  return (await todoCounts(db, [{ id: eventId, role }])).get(eventId) ?? 0;
}

/** The same for all of someone's events at once: two or three questions to the database, however many events there are. */
export async function todoCounts(db: Db, events: { id: string; role: string }[]): Promise<Map<string, number>> {
  const mine = events.filter((e) => ['owner', 'treasurer'].includes(e.role)).map((e) => e.id);
  const out = new Map<string, number>();
  if (mine.length === 0) return out;
  const rows = await db.query(`${SELECT} WHERE t.event_id = ANY($1::text[]) AND t.status='open'`, [mine]);
  if (rows.length) {
    const bals = await pledgeBalances(db, [...new Set(rows.map((r) => r.event_id as string))]);
    const cards = new Map<string, Set<string>>(); // one card per person, or per thing to read
    for (const r of rows) {
      if (whyNot(r, bals.get(r.pledge_id))) continue;
      cards.set(r.event_id, (cards.get(r.event_id) ?? new Set()).add(INFO_KINDS.includes(r.kind) ? r.id : r.pledge_id));
    }
    for (const [id, set] of cards) out.set(id, set.size);
  }
  // Decisions are the organizer's.
  const owned = events.filter((e) => e.role === 'owner').map((e) => e.id);
  if (owned.length) {
    const decisions = await db.query<{ event_id: string; n: number }>(
      `SELECT event_id, COUNT(*)::int AS n FROM (
         SELECT p.event_id FROM pledge_change_requests c JOIN pledges p ON p.id=c.pledge_id WHERE p.event_id = ANY($1::text[]) AND c.status='pending'
         UNION ALL
         SELECT event_id FROM member_invites WHERE event_id = ANY($1::text[]) AND claimed_by IS NOT NULL AND approved_at IS NULL AND cancelled_at IS NULL) d
        GROUP BY event_id`, [owned]);
    for (const d of decisions) out.set(d.event_id, (out.get(d.event_id) ?? 0) + d.n);
  }
  return out;
}

/** Which reminder wording fits today, whatever day it was planned for. */
function reminderStage(t: any): Stage {
  if (t.vars?.nudge || !t.due_date) return 'nudge';
  const today = localDate();
  const due = String(t.due_date).slice(0, 10);
  return due > today ? 'before' : due === today ? 'due' : 'after';
}

/** One message with everything that waits for this person, in their language and the right tone for the event. */
async function messageText(db: Db, tasks: any[], bal: PledgeBalance | undefined, confirmLink: string | null): Promise<string> {
  const t = tasks[0];
  const has = (k: TaskKind) => tasks.find((x) => x.kind === k);
  const locale = ['en', 'lg', 'sw'].includes(t.locale) ? t.locale : 'en';
  const pledgeLink = `${APP_URL()}/p/${t.access_token}`;
  const link = confirmLink ?? pledgeLink;
  const money = (n: number) => formatMoney(n, t.currency);
  const base = {
    name: String(t.display_name).split(' ')[0] ?? '', event: t.title, amount: money(bal?.pledged ?? Number(t.pledge_amount)),
    balance: money(Math.max(0, bal?.balance ?? 0)), date: t.due_date ? formatDate(t.due_date) : '', link,
  };
  const say = (stage: Stage, vars: Record<string, string> = base) => renderMessage(db, t.type as EventType, locale, stage, vars);
  const parts: string[] = [];
  const recorded = has('recorded');
  const first = has('welcome') ?? recorded;
  if (first && confirmLink) {
    const paid = Number(recorded?.vars?.paid ?? 0);
    parts.push(recorded ? await say(paid > 0 ? 'recorded_paid' : 'recorded', { ...base, paid: money(paid) }) : await say('welcome'));
  } else if (first || has('link')) parts.push(await say('link'));
  for (const x of tasks.filter((k) => k.kind === 'thanks')) {
    parts.push(await say('thanks', { ...base, amount: money(Number(x.vars?.amount ?? 0)), link: x.vars?.receipt ? `${APP_URL()}/r/${x.vars.receipt}` : link }));
  }
  const rem = has('reminder');
  if (rem) parts.push(await say(reminderStage(rem)), STOP_LINE[locale]!);
  return parts.join('\n\n');
}

export type OpenResult =
  | { gone: string } // nothing left to send, and why
  | { busy: string } // someone else opened it less than 10 minutes ago
  | { taskIds: string[]; text: string; wa: string; tel: string; late: boolean };

/** Open one person's message: check again, reserve it for 10 minutes, and write the final text. */
export async function openTask(db: Db, eventId: string, user: { id: string }, pledgeId: string, force = false): Promise<OpenResult> {
  const rows = await db.query(`${SELECT} WHERE t.event_id=$1 AND t.pledge_id=$2 AND t.status='open' ORDER BY t.created_at, t.id`, [eventId, pledgeId]);
  if (rows.length === 0) return { gone: 'done' };
  const bal = (await pledgeBalances(db, eventId)).get(pledgeId);
  const good: any[] = [];
  let reason = 'done';
  for (const t of rows) {
    if (INFO_KINDS.includes(t.kind)) continue;
    const why = whyNot(t, bal);
    if (!why) { good.push(t); continue; }
    reason = why;
    await closeTasks(db, [t.id], 'cancelled', null, why);
  }
  if (good.length === 0) return { gone: reason };
  const ids = good.map((t) => t.id as string);
  // One statement decides who gets it, so two people can never both be told "it's yours".
  const mine = await db.query(
    `UPDATE message_tasks SET claimed_by=$2, claimed_until=now() + interval '${CLAIM_MINUTES} minutes'
      WHERE id = ANY($1::text[]) AND status='open' AND ($3 OR claimed_by IS NULL OR claimed_by=$2 OR claimed_until < now()) RETURNING id`, [ids, user.id, force]);
  if (mine.length < ids.length) {
    await db.query(`UPDATE message_tasks SET claimed_by=NULL, claimed_until=NULL WHERE id = ANY($1::text[]) AND claimed_by=$2`, [mine.map((m) => m.id), user.id]);
    const other = good.find((t) => t.claimed_by && t.claimed_by !== user.id);
    return { busy: other?.claimed_name ?? '…' };
  }
  const needsConfirm = good.some((t) => t.kind === 'welcome' || t.kind === 'recorded') && !good[0].confirmed_at;
  const text = await messageText(db, good, bal, needsConfirm ? await newConfirmLink(db, pledgeId, user.id) : null);
  const s = await getSettings(db);
  const phone = String(good[0].phone);
  return {
    taskIds: ids, text, tel: `tel:${phone}`, wa: `https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`,
    late: inQuietHours(new Date(), s.quiet_hours_start, s.quiet_hours_end),
  };
}

/** What happened after WhatsApp opened. Only "sent" ever marks anything as sent. */
export async function finishTask(db: Db, eventId: string, user: { id: string }, taskIds: string[], result: 'sent' | 'later' | 'skip') {
  const own = (await db.query(`SELECT id FROM message_tasks WHERE event_id=$1 AND id = ANY($2::text[])`, [eventId, taskIds])).map((r) => r.id as string);
  if (own.length === 0) throw new EventError('not_found');
  if (result === 'later') {
    await db.query(`UPDATE message_tasks SET claimed_by=NULL, claimed_until=NULL WHERE id = ANY($1::text[]) AND status='open' AND claimed_by=$2`, [own, user.id]);
    return;
  }
  await closeTasks(db, own, result === 'sent' ? 'sent' : 'skipped', user.id, null);
}

/** Skip or tick off without opening. `cardId` is a pledge, or a task for things that only need reading. */
export async function dismissCard(db: Db, eventId: string, user: { id: string }, cardId: string) {
  const rows = await db.query(
    `SELECT id FROM message_tasks WHERE event_id=$1 AND status='open' AND (id=$2 OR (pledge_id=$2 AND kind <> ALL($3::text[])))`, [eventId, cardId, INFO_KINDS]);
  if (rows.length) await closeTasks(db, rows.map((r) => r.id), 'skipped', user.id, null);
}

async function closeTasks(db: Db, ids: string[], status: 'sent' | 'skipped' | 'cancelled', actor: string | null, reason: string | null) {
  await db.tx(async (q) => {
    const rows = await q.query(
      `UPDATE message_tasks SET status=$2, done_by=$3, done_at=now(), close_reason=$4, claimed_by=NULL, claimed_until=NULL
        WHERE id = ANY($1::text[]) AND status='open' RETURNING id, event_id, pledge_id, kind, reminder_id`, [ids, status, actor, reason]);
    for (const t of rows) {
      if (t.reminder_id) {
        if (status === 'sent') await q.query(`UPDATE reminders SET status='sent', sent_at=now() WHERE id=$1 AND status='queued'`, [t.reminder_id]);
        else await q.query(`UPDATE reminders SET status='skipped', skip_reason=$2 WHERE id=$1 AND status='queued'`, [t.reminder_id, reason ?? 'skipped_by_hand']);
      }
      if (status === 'sent') await audit(q, { actor, action: 'message.sent_by_hand', entityType: 'pledge', entityId: t.pledge_id ?? t.id, eventId: t.event_id, details: { kind: t.kind } });
    }
  });
}

/** The person answered STOP: no more reminders for this pledge. Works at once, also for reminders already waiting. */
export async function stopReminders(db: Db, eventId: string, pledgeId: string, actor: string) {
  const rows = await db.query(`UPDATE pledges SET reminders_stopped_at=COALESCE(reminders_stopped_at, now()) WHERE id=$1 AND event_id=$2 RETURNING id`, [pledgeId, eventId]);
  if (!rows[0]) throw new EventError('not_found');
  const open = await db.query(`SELECT id FROM message_tasks WHERE pledge_id=$1 AND kind='reminder' AND status='open'`, [pledgeId]);
  if (open.length) await closeTasks(db, open.map((r) => r.id), 'cancelled', null, 'opted_out');
  await db.query(`UPDATE reminders SET status='skipped', skip_reason='opted_out' WHERE pledge_id=$1 AND status='scheduled'`, [pledgeId]);
  await audit(db, { actor, action: 'pledge.reminders_stopped', entityType: 'pledge', entityId: pledgeId, eventId });
}

/** Last messages sent by hand, for the pledge list: "Reminder sent by Grace, 3 Jan". */
export async function sentHistory(db: Db, eventId: string): Promise<Map<string, { kind: TaskKind; by: string; at: string }[]>> {
  const rows = await db.query(
    `SELECT t.pledge_id, t.kind, t.done_at, COALESCE(u.name, u.email, '') AS by FROM message_tasks t LEFT JOIN users u ON u.id=t.done_by
      WHERE t.event_id=$1 AND t.status='sent' AND t.pledge_id IS NOT NULL ORDER BY t.done_at DESC LIMIT 1000`, [eventId]);
  const m = new Map<string, { kind: TaskKind; by: string; at: string }[]>();
  for (const r of rows) {
    const list = m.get(r.pledge_id) ?? [];
    if (list.length < 5) m.set(r.pledge_id, [...list, { kind: r.kind, by: r.by, at: formatDate(localDate(new Date(r.done_at))) }]);
  }
  return m;
}
