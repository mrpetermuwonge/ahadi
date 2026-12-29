import type { Db } from '../db';
import { APP_URL } from '../config';
import { newId } from '../ids';
import { reportError } from '../monitor';
import { sendEmail } from '../channels';
import { canSendOptionalEmail } from './emailQuota';

/**
 * Emails that tell Ahadi staff something is waiting. They only point to the admin panel: phone numbers are masked
 * by the caller and codes or private links never go in. Everything also shows in the panel, so a failed email
 * loses nothing. ADMIN_ALERT_EMAILS = comma-separated addresses.
 */
export const alertAddresses = () => (process.env.ADMIN_ALERT_EMAILS || '').split(',').map((s) => s.trim()).filter((s) => s.includes('@')).slice(0, 5);

const WAIT_MINUTES = 10;

/** Note something for staff. The same key is noted once. Never stops the action that caused it. */
export async function adminAlert(db: Db, a: { kind: string; key: string; line: string; path: string }) {
  try {
    const [row] = await db.query(
      `INSERT INTO admin_alerts(id, kind, line, alert_key, path) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (alert_key) DO NOTHING RETURNING id`,
      [newId('al'), a.kind, a.line.slice(0, 200), a.key, a.path]);
    if (row) await sendAdminAlerts(db);
  } catch (e) {
    reportError(e, 'admin alert');
  }
}

/**
 * Send what is waiting as one email. The first alert goes at once; anything within the next 10 minutes waits and
 * goes together (the background job sends the rest).
 */
export async function sendAdminAlerts(db: Db): Promise<{ sent: number }> {
  const to = alertAddresses();
  if (to.length === 0 || !(await canSendOptionalEmail(db))) return { sent: 0 };
  const [{ recent }] = await db.query<{ recent: boolean }>(
    `SELECT EXISTS (SELECT 1 FROM admin_alerts WHERE emailed_at > now() - interval '${WAIT_MINUTES} minutes') AS recent`);
  if (recent) return { sent: 0 };
  // Taken first, so two jobs at the same moment can not send the same alerts twice.
  const rows = await db.query<{ id: string; line: string; path: string }>(
    `UPDATE admin_alerts SET emailed_at=now() WHERE emailed_at IS NULL AND created_at > now() - interval '3 days' RETURNING id, line, path`);
  if (rows.length === 0) return { sent: 0 };
  const lines = rows.map((r) => `${r.line}\n${APP_URL()}${r.path}`);
  const subject = rows.length === 1 ? `Ahadi: ${rows[0].line}` : `Ahadi: ${rows.length} things need you`;
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
  const html = `<div style="font-family:Segoe UI,Roboto,Arial,sans-serif;color:#18211F;max-width:480px"><h2 style="color:#0D5C54">Ahadi</h2><ul>${rows
    .map((r) => `<li style="margin:0 0 12px"><a href="${esc(APP_URL() + r.path)}">${esc(r.line)}</a></li>`).join('')}</ul></div>`;
  let ok = false;
  for (const addr of to) ok = (await sendEmail(db, addr, subject, lines.join('\n\n'), html, 'admin_alert')).ok || ok;
  if (!ok) await db.query(`UPDATE admin_alerts SET emailed_at=NULL WHERE id = ANY($1)`, [rows.map((r) => r.id)]);
  return { sent: ok ? rows.length : 0 };
}
