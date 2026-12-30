/**
 * Move an account that only has a phone number to email login:
 *   npm run account:set-email -- 0772123456 name@gmail.com
 * Uses DATABASE_URL (or the local database). Refuses an email that already belongs to another account.
 */
import { getDb } from '../src/lib/db';
import { audit } from '../src/lib/audit';
import { normalizePhone } from '../src/lib/phone';
import { normalizeEmail } from '../src/lib/services/auth';

async function main() {
  const phone = normalizePhone(process.argv[2] ?? '');
  const email = normalizeEmail(process.argv[3] ?? '');
  if (!phone || !email) throw new Error('Usage: npm run account:set-email -- <phone> <email>');
  const db = await getDb();
  await db.tx(async (q) => {
    const [u] = await q.query('SELECT id, email FROM users WHERE phone=$1 FOR UPDATE', [phone]);
    if (!u) throw new Error(`No account has the number ${phone}.`);
    const [taken] = await q.query('SELECT id FROM users WHERE email=$1 AND id<>$2', [email, u.id]);
    if (taken) throw new Error(`${email} already belongs to another account. Nothing was changed.`);
    if (u.email === email) return;
    await q.query('UPDATE users SET email=$2, email_verified_at=NULL, google_sub=NULL WHERE id=$1', [u.id, email]);
    await q.query('DELETE FROM sessions WHERE user_id=$1', [u.id]);
    await q.query('DELETE FROM trusted_devices WHERE user_id=$1', [u.id]);
    await q.query('DELETE FROM user_passwords WHERE user_id=$1', [u.id]);
    await audit(q, { actor: null, action: 'account.email_set', entityType: 'user', entityId: u.id, details: { via: 'command', before: u.email ?? null, after: email } });
  });
  console.log(`Done. Log in with ${email}.`);
}
main().then(() => process.exit(0), (e) => { console.error((e as Error).message); process.exit(1); });
