import type { Db } from '../db';
import { newId } from '../ids';
import { getSettings } from '../settings';
import { localDate } from '../time';
import { adminAlert } from './adminAlerts';
import { addTask } from './messageTasks';

/**
 * Many new pledges that nobody confirmed can mean someone is typing false ones. Nobody is blocked: the organizer
 * gets a note on the to-do list, and Ahadi staff see it under Reports & flags. Once a day per event.
 */
export async function flagUnconfirmedFlood(db: Db, eventId: string) {
  const s = await getSettings(db);
  const [r] = await db.query<{ waiting: number; total: number }>(
    `SELECT COUNT(*) FILTER (WHERE needs_confirm AND confirmed_at IS NULL AND disputed_at IS NULL)::int AS waiting, COUNT(*)::int AS total
       FROM pledges WHERE event_id=$1 AND created_at > now() - interval '24 hours'`, [eventId]);
  if (r.waiting < s.unconfirmed_alert_count || r.waiting * 2 < r.total) return;
  const day = localDate();
  const fresh = await addTask(db, { eventId, kind: 'many_unconfirmed', key: `many_unconfirmed:${eventId}:${day}`, vars: { count: r.waiting } });
  if (!fresh) return;
  await db.query(`INSERT INTO reports(id, event_id, source, reason) VALUES ($1,$2,'system',$3)`, [newId('rep'), eventId, `many_unconfirmed: ${r.waiting} new pledges in 24 hours are not confirmed`]);
  await adminAlert(db, { kind: 'flag', key: `many_unconfirmed:${eventId}:${day}`, line: 'An event has an unusual number of unconfirmed pledges', path: '/admin?tab=flags' });
}
