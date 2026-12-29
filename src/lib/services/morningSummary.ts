import type { Db } from '../db';
import { APP_URL } from '../config';
import { manualMode } from '../mode';
import { localDate, localHour } from '../time';
import { emailOne } from './committeeAlerts';
import { canSendOptionalEmail } from './emailQuota';
import { todoCount } from './messageTasks';

/**
 * One morning email to organizers and treasurers who have messages waiting. Never when there is nothing to do, once
 * a day at most, and it stops early when the day's free emails are needed for login codes.
 */
export async function sendMorningSummaries(db: Db, now = new Date()): Promise<number> {
  const hour = localHour(now);
  if (!manualMode() || hour < 7 || hour >= 11 || !(await canSendOptionalEmail(db))) return 0;
  const today = localDate(now);
  const people = await db.query(
    `SELECT u.id, u.email FROM users u WHERE u.email IS NOT NULL AND u.email_verified_at IS NOT NULL AND u.email_summary AND u.suspended_at IS NULL
        AND (u.summary_sent_on IS NULL OR u.summary_sent_on < $1::date)
        AND EXISTS (SELECT 1 FROM event_members m JOIN events e ON e.id=m.event_id JOIN message_tasks t ON t.event_id=e.id AND t.status='open'
                     WHERE m.user_id=u.id AND m.role IN ('owner','treasurer') AND e.status='active' AND NOT e.frozen) LIMIT 15`, [today]);
  let sent = 0;
  for (const p of people) {
    if (!(await canSendOptionalEmail(db))) break;
    const [mine] = await db.query(`UPDATE users SET summary_sent_on=$2::date WHERE id=$1 AND (summary_sent_on IS NULL OR summary_sent_on < $2::date) RETURNING id`, [p.id, today]);
    if (!mine) continue;
    const events = await db.query(
      `SELECT e.id, e.title, m.role FROM event_members m JOIN events e ON e.id=m.event_id WHERE m.user_id=$1 AND m.role IN ('owner','treasurer') AND e.status='active' AND NOT e.frozen`, [p.id]);
    const lines: string[] = [];
    let first = '';
    let total = 0;
    for (const e of events) {
      const n = await todoCount(db, e.id, p.id, e.role);
      if (!n) continue;
      total += n;
      first ||= e.id;
      lines.push(`${n} ${n === 1 ? 'thing' : 'things'} to do for ${e.title}`);
    }
    if (!total) continue;
    const r = await emailOne(db, p.email, `Ahadi: ${lines.length === 1 ? lines[0] : `${total} things to do`}`,
      `Good morning. You have ${lines.join(', and ')}. To stop this email, open My account: ${APP_URL()}/app/account`, `/app/e/${first}/todo`);
    if (r.ok) sent++;
  }
  return sent;
}
