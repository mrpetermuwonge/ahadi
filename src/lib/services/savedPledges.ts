import type { Db } from '../db';
import { randomId, sha256 } from '../ids';

/**
 * "My pledges" on the phone that made them. The phone holds one random secure cookie; the server keeps only its
 * hash and which pledges it may open. Typing a phone number never opens anything.
 */
export const SAVED_COOKIE = 'ahadi_saved';
export const SAVED_DAYS = 90;

export async function savePledge(db: Db, current: string | undefined | null, pledgeId: string): Promise<string> {
  const token = current && /^[a-z0-9]{40}$/.test(current) ? current : randomId(40);
  await db.query(
    `INSERT INTO pledger_saved(device_hash, pledge_id, expires_at) VALUES ($1,$2, now() + interval '${SAVED_DAYS} days')
     ON CONFLICT (device_hash, pledge_id) DO UPDATE SET expires_at=EXCLUDED.expires_at`, [sha256(token), pledgeId]);
  return token;
}

export async function savedPledgeIds(db: Db, token: string | undefined | null): Promise<string[]> {
  if (!token) return [];
  const rows = await db.query(`SELECT pledge_id FROM pledger_saved WHERE device_hash=$1 AND expires_at > now()`, [sha256(token)]);
  return rows.map((r) => r.pledge_id);
}

/** Remove one pledge from this phone, or everything ("Not my phone"). */
export async function forgetSaved(db: Db, token: string | undefined | null, pledgeToken?: string) {
  if (!token) return;
  if (pledgeToken) await db.query(`DELETE FROM pledger_saved WHERE device_hash=$1 AND pledge_id=(SELECT id FROM pledges WHERE access_token=$2)`, [sha256(token), pledgeToken]);
  else await db.query(`DELETE FROM pledger_saved WHERE device_hash=$1`, [sha256(token)]);
}
