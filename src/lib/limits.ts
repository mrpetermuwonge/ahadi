import type { Db } from './db';
import { sha256 } from './ids';

/**
 * Limits that hold across all of Cloudflare's servers: counted in the database, not in memory.
 * Returns false when the limit is reached; otherwise records this attempt and returns true.
 * Only a hash of the key (address, email or phone) is stored.
 */
export async function withinLimit(db: Db, kind: string, key: string, max: number, windowSeconds: number): Promise<boolean> {
  const h = sha256(`${kind}:${key}`);
  const [{ n }] = await db.query<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM request_limits WHERE kind=$1 AND key_hash=$2 AND at > now() - ($3 || ' seconds')::interval`,
    [kind, h, String(windowSeconds)],
  );
  if (n >= max) return false;
  await db.query('INSERT INTO request_limits(kind, key_hash) VALUES ($1,$2)', [kind, h]);
  return true;
}
