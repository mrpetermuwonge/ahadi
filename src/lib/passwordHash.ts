import crypto from 'node:crypto';
import type { Db } from './db';
import { APP_SECRET } from './config';

/**
 * Passwords are never stored. First the app mixes the password with APP_SECRET (so the database alone is not enough
 * to guess passwords, and never sees one), then it is hashed slowly: with bcrypt inside PostgreSQL, because a
 * Cloudflare Worker has too little computing time per request, or with scrypt in the app for the embedded database.
 * Changing APP_SECRET makes every password stop working; people then choose a new one with an emailed code.
 */
const ROUNDS = 10;
/** A valid hash of nothing: checked when there is no account or password, so the answer takes just as long. */
const NOBODY = '$2a$10$abcdefghijklmnopqrstuuPKwTQzWcwX1C0mXkS1wXQbbVYbPaqZa';
const embedded = (db: Db) => !!db.backup;
const mix = (password: string) => crypto.createHmac('sha256', `${APP_SECRET()}:password`).update(password.normalize('NFKC')).digest('base64');

const scrypt = (value: string, salt: string) =>
  new Promise<string>((ok, fail) => crypto.scrypt(value, salt, 32, { N: 16384, r: 8, p: 1 }, (e, k) => (e ? fail(e) : ok(k.toString('hex')))));

export async function hashPassword(db: Db, password: string): Promise<string> {
  const v = mix(password);
  if (embedded(db)) {
    const salt = crypto.randomBytes(16).toString('hex');
    return `scrypt$${salt}$${await scrypt(v, salt)}`;
  }
  const [r] = await db.query<{ h: string }>(`SELECT crypt($1, gen_salt('bf', ${ROUNDS})) AS h`, [v]);
  return r.h;
}

/** Always does the slow work, also when there is nothing to compare with. */
export async function checkPassword(db: Db, password: string, hash: string | null | undefined): Promise<boolean> {
  const v = mix(password);
  if (embedded(db)) {
    const [, salt, want] = (hash ?? 'scrypt$none$').split('$');
    const got = await scrypt(v, salt || 'none');
    return !!want && want.length === got.length && crypto.timingSafeEqual(Buffer.from(want), Buffer.from(got));
  }
  const usable = !!hash && hash.startsWith('$2');
  const [r] = await db.query<{ ok: boolean }>('SELECT crypt($1, $2) = $2 AS ok', [v, usable ? hash : NOBODY]);
  return usable && r.ok;
}
