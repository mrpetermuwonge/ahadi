import type { Db } from '../db';
import { audit } from '../audit';
import { newId } from '../ids';
import { maskPhone, normalizePhone } from '../phone';
import { adminAlert } from './adminAlerts';
import { EventError } from './events';

/**
 * Mobile money numbers for withdrawals. A number someone typed proves nothing, so Ahadi staff call it, check the
 * registered name and mark it as checked. Until then no withdrawal can use it (enforced in payouts.ts too).
 * Changing to another number also waits 24 hours, so a stolen login can not empty an event overnight.
 */
export const CHANGE_WAIT_HOURS = 24;

export async function addPayoutNumber(db: Db, userId: string, rawPhone: string, rawName: string) {
  const phone = normalizePhone(rawPhone);
  if (!phone) throw new EventError('invalid_phone');
  const name = rawName.replace(/\s+/g, ' ').trim();
  if (name.length < 3 || name.length > 80 || !/\p{L}/u.test(name)) throw new EventError('invalid_name');
  const id = await db.tx(async (q) => {
    await q.query('SELECT 1 FROM users WHERE id=$1 FOR UPDATE', [userId]);
    const mine = await q.query(`SELECT * FROM payout_accounts WHERE user_id=$1 AND kind='mobile_money'`, [userId]);
    const same = mine.find((a) => a.phone === phone);
    if (same?.verified) throw new EventError('number_already_checked');
    // The first number has no wait. A different one than before does.
    const change = mine.some((a) => a.phone !== phone && (a.registered_name || a.checked_at));
    let accountId = same?.id as string | undefined;
    if (same) {
      await q.query(`UPDATE payout_accounts SET registered_name=$2, rejected_at=NULL, check_note=NULL,
                       usable_from=CASE WHEN $3 THEN COALESCE(usable_from, now() + interval '${CHANGE_WAIT_HOURS} hours') ELSE usable_from END WHERE id=$1`, [same.id, name, change]);
    } else {
      accountId = newId('pa');
      await q.query(
        `INSERT INTO payout_accounts(id, user_id, kind, label, phone, verified, registered_name, usable_from)
         VALUES ($1,$2,'mobile_money','Mobile money',$3,false,$4, CASE WHEN $5 THEN now() + interval '${CHANGE_WAIT_HOURS} hours' END)`, [accountId, userId, phone, name, change]);
    }
    await audit(q, { actor: userId, action: 'payout_number.added', entityType: 'payout_account', entityId: accountId!, details: { phone: maskPhone(phone), change } });
    return accountId!;
  });
  await adminAlert(db, { kind: 'check_number', key: `check_number:${id}:${Date.now()}`, line: `Check a withdrawal number (${maskPhone(phone)})`, path: '/admin?tab=payouts' });
}

export async function numbersToCheck(db: Db) {
  return db.query(
    `SELECT a.id, a.phone, a.registered_name, a.usable_from, a.created_at, u.id AS user_id, u.name, u.email,
            (SELECT string_agg(e.title, ', ') FROM event_members m JOIN events e ON e.id=m.event_id WHERE m.user_id=u.id AND m.role='owner') AS events
       FROM payout_accounts a JOIN users u ON u.id=a.user_id
      WHERE NOT a.verified AND a.rejected_at IS NULL AND a.registered_name IS NOT NULL ORDER BY a.created_at`);
}

/** Staff called the number and the registered name matches (or not). Never for your own number. */
export async function decidePayoutNumber(db: Db, staffId: string, accountId: string, ok: boolean, note: string) {
  if (note.trim().length < 5) throw new EventError('reason_required');
  await db.tx(async (q) => {
    const [a] = await q.query('SELECT * FROM payout_accounts WHERE id=$1 FOR UPDATE', [accountId]);
    if (!a || a.verified || a.rejected_at) throw new EventError('not_found');
    if (a.user_id === staffId) throw new EventError('conflict_of_interest');
    await q.query(
      `UPDATE payout_accounts SET verified=$2, checked_by=$3, checked_at=now(), check_note=$4, rejected_at=CASE WHEN $2 THEN NULL ELSE now() END WHERE id=$1`,
      [accountId, ok, staffId, note.trim().slice(0, 300)]);
    // One checked number at a time: the newly checked one replaces the old.
    if (ok) await q.query(`UPDATE payout_accounts SET verified=false WHERE user_id=$1 AND kind='mobile_money' AND id<>$2 AND verified`, [a.user_id, accountId]);
    await audit(q, { actor: staffId, action: ok ? 'payout_number.checked' : 'payout_number.rejected', entityType: 'payout_account', entityId: accountId, details: { note: note.trim() } });
  });
}
