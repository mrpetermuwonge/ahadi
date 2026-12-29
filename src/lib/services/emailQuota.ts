import type { Db } from '../db';
import { emailProviderName } from '../channels';

/**
 * The free email plan allows 100 emails a day. Login codes always come first:
 *   - optional emails (alerts, morning summaries) stop once 60 went out today
 *   - staff are warned at 80
 *   - at the limit the login page says so and points to Google
 * Raise EMAIL_DAILY_LIMIT after moving to a paid plan; the other two follow it.
 */
export const emailDailyLimit = () => Math.max(1, Number(process.env.EMAIL_DAILY_LIMIT) || 100);
export const optionalEmailStop = () => Math.floor(emailDailyLimit() * 0.6);
export const emailWarnAt = () => Math.floor(emailDailyLimit() * 0.8);

export async function emailsSentToday(db: Db): Promise<number> {
  const [r] = await db.query<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM messages_log
      WHERE channel='email' AND status='sent' AND created_at >= (date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC')`);
  return r.n;
}

/** Really able to send? False when email is not set up, so nothing may pretend that it was sent. */
export const emailWorks = () => emailProviderName() === 'resend' && !!process.env.RESEND_API_KEY && !!process.env.EMAIL_FROM;
export const canSendOptionalEmail = async (db: Db) => emailWorks() && (await emailsSentToday(db)) < optionalEmailStop();
