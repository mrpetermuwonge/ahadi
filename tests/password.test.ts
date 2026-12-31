import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makePglite, migrate, setDbForTests, type Db } from '@/lib/db';
import { sha256 } from '@/lib/ids';
import { requestCode, userFromToken, createSession } from '@/lib/services/auth';
import { smartLogin } from '@/lib/services/login';
import { loginWithPassword, passwordProblem, setPassword } from '@/lib/services/passwords';
import { sendStepUpCode, verifyStepUp } from '@/lib/services/stepUp';
import { changeAccountEmail, signOutEverywhere } from '@/lib/services/accounts';
import { setAdminRole } from '@/lib/services/adminTeam';
import { saveSetting } from '@/lib/settings';

/** Email and password login, with a code on a new browser and after idle days. */
let db: Db;
let mails: { to: string[]; subject: string }[];
const ENV = { ...process.env };
const EMAIL = 'grace@example.com';
const PW = 'three blue goats';
const lastCode = () => mails.at(-1)!.subject.match(/\d{6}/)![0];

beforeEach(async () => {
  Object.assign(process.env, { PHONE_MESSAGES: 'manual', EMAIL_PROVIDER: 'resend', RESEND_API_KEY: 'test', EMAIL_FROM: 'Ahadi <login@example.com>', OTP_SHOW_ON_SCREEN: 'false' });
  mails = [];
  vi.stubGlobal('fetch', vi.fn(async (_u: string, init: any) => { mails.push(JSON.parse(init.body)); return new Response('{"id":"x"}'); }));
  db = await makePglite();
  await migrate(db);
  setDbForTests(db);
});
afterEach(() => { vi.unstubAllGlobals(); process.env = { ...ENV }; });

async function byCode(email = EMAIL, extra: any = {}) {
  await requestCode(db, { kind: 'email', value: email });
  const r = await smartLogin(db, { kind: 'email', value: email, code: lastCode(), intent: 'auto', ...extra });
  if (r.portal !== 'organizer') throw new Error('portal');
  return r;
}
/** First login with a code, then a password. */
async function join(email = EMAIL) {
  const r = await byCode(email);
  const user = (await userFromToken(db, r.sessionToken))!;
  await setPassword(db, user as any, r.sessionToken, PW);
  return { ...r, user, device: r.deviceToken! };
}

describe('password login', () => {
  it('first login by code leads to choosing a password; then the password is enough on that browser', async () => {
    const first = await byCode(EMAIL, { next: '/app/new' });
    expect(first.redirect).toBe('/app/account/password?next=%2Fapp%2Fnew');
    const user = (await userFromToken(db, first.sessionToken))!;
    expect(user.has_password).toBe(false);
    await setPassword(db, user as any, first.sessionToken, PW);
    expect((await userFromToken(db, first.sessionToken))!.has_password).toBe(true);
    const sent = mails.length;
    const again = await loginWithPassword(db, { email: ' Grace@Example.com ', password: PW, device: first.deviceToken });
    expect('token' in again).toBe(true);
    expect(mails.length).toBe(sent);
    // A later login by code goes straight on, unless the password was forgotten.
    expect((await byCode()).redirect).toBe('/app');
    expect((await byCode(EMAIL, { newPassword: true })).redirect).toContain('/app/account/password');
    // The password itself is stored nowhere, and an account row never carries its hash.
    const [h] = await db.query('SELECT hash FROM user_passwords');
    expect(h.hash).not.toContain(PW);
    expect(JSON.stringify(await userFromToken(db, first.sessionToken))).not.toContain(h.hash);
  });

  it('a new browser, a shared phone, idle days and 30 days each need a code after the password', async () => {
    const { device, user } = await join();
    const needsCode = async (d: string | null, shared = false) => 'codeSent' in (await loginWithPassword(db, { email: EMAIL, password: PW, device: d, shared }));
    expect(await needsCode(null)).toBe(true);
    expect(await needsCode('made-up')).toBe(true);
    expect(await needsCode(device, true)).toBe(true);
    expect(await needsCode(device)).toBe(false);
    await db.query(`UPDATE trusted_devices SET last_seen_at=now() - interval '2 days 23 hours'`);
    expect(await needsCode(device)).toBe(false);
    await db.query(`UPDATE trusted_devices SET last_seen_at=now() - interval '3 days 1 minute'`);
    expect(await needsCode(device)).toBe(true);
    await saveSetting(db, 'login_idle_days', 7, user.id);
    expect(await needsCode(device)).toBe(false);
    await db.query('DELETE FROM request_limits');
    await db.query(`UPDATE trusted_devices SET verified_at=now() - interval '31 days'`);
    expect(await needsCode(device)).toBe(true);
    // Shared phones are never remembered.
    expect((await byCode(EMAIL, { shared: true })).deviceToken).toBeNull();
  });

  it('one browser is not trusted for another account', async () => {
    const a = await join();
    await join('other@example.com');
    expect('codeSent' in (await loginWithPassword(db, { email: 'other@example.com', password: PW, device: a.device }))).toBe(true);
  });

  it('a login ends after 3 idle days, and use keeps the login and its browser alive', async () => {
    const { sessionToken, device } = await join();
    await db.query(`UPDATE sessions SET last_seen_at=now() - interval '2 days'`);
    await db.query(`UPDATE trusted_devices SET last_seen_at=now() - interval '2 days'`);
    expect(await userFromToken(db, sessionToken)).toBeTruthy();
    const [d] = await db.query(`SELECT last_seen_at > now() - interval '1 minute' AS fresh FROM trusted_devices WHERE token_hash=$1`, [sha256(device)]);
    expect(d.fresh).toBe(true);
    await db.query(`UPDATE sessions SET last_seen_at=now() - interval '3 days 1 minute'`);
    expect(await userFromToken(db, sessionToken)).toBeNull();
    await db.query(`INSERT INTO settings(key, value) VALUES ('login_idle_days', '0')`); // a mistake can not lock everyone out
    const t = await createSession(db, (await db.query('SELECT id FROM users'))[0].id);
    expect(await userFromToken(db, t)).toBeTruthy();
  });

  it('same answer for a wrong password, no password and no account; no email is sent; tries are limited but codes still work', async () => {
    await join();
    await byCode('nopass@example.com');
    const sent = mails.length;
    for (const email of [EMAIL, 'nopass@example.com', 'nobody@example.com']) {
      await expect(loginWithPassword(db, { email, password: 'wrong words here' })).rejects.toMatchObject({ code: 'wrong_login' });
    }
    expect(mails.length).toBe(sent);
    for (let i = 0; i < 9; i++) await loginWithPassword(db, { email: EMAIL, password: 'nope nope' }).catch(() => {});
    await expect(loginWithPassword(db, { email: EMAIL, password: PW })).rejects.toMatchObject({ code: 'too_many_passwords' });
    await expect(byCode()).resolves.toBeTruthy();
  });

  it('changing it needs a fresh code, ends other logins and tells the owner', async () => {
    const a = await join();
    const other = await createSession(db, a.user.id);
    await db.query(`UPDATE sessions SET proven_at=now() - interval '16 minutes'`);
    await expect(setPassword(db, a.user as any, a.sessionToken, 'four green goats')).rejects.toMatchObject({ code: 'step_up_required' });
    await expect(setPassword(db, a.user as any, other, 'four green goats')).rejects.toMatchObject({ code: 'step_up_required' });
    await sendStepUpCode(db, a.user as any);
    await verifyStepUp(db, a.user as any, a.sessionToken, lastCode());
    expect(await setPassword(db, a.user as any, a.sessionToken, 'four green goats')).toEqual({ changed: true });
    expect(mails.at(-1)!.subject).toContain('password was changed');
    expect(await userFromToken(db, other)).toBeNull();
    expect(await userFromToken(db, a.sessionToken)).toBeTruthy();
    await expect(loginWithPassword(db, { email: EMAIL, password: PW, device: a.device })).rejects.toMatchObject({ code: 'wrong_login' });
    expect('token' in (await loginWithPassword(db, { email: EMAIL, password: 'four green goats', device: a.device }))).toBe(true);
  });

  it('staff actions close it: signed out everywhere, new role, new email, suspended', async () => {
    const admin = (await userFromToken(db, (await byCode('boss@example.com')).sessionToken))!;
    await db.query(`UPDATE users SET is_admin=true, admin_role='super' WHERE id=$1`, [admin.id]);
    const a = await join();
    const code = async (d: string | null) => 'codeSent' in (await loginWithPassword(db, { email: EMAIL, password: PW, device: d }));
    await signOutEverywhere(db, admin.id, a.user.id);
    expect(await code(a.device)).toBe(true);
    const b = await byCode();
    await setAdminRole(db, admin.id, EMAIL, 'support');
    expect(await code(b.deviceToken)).toBe(true);
    await changeAccountEmail(db, admin.id, a.user.id, 'new@example.com', 'Lost the old mailbox');
    await expect(loginWithPassword(db, { email: 'new@example.com', password: PW })).rejects.toMatchObject({ code: 'wrong_login' });
    const c = await join('third@example.com');
    await db.query('UPDATE users SET suspended_at=now() WHERE id=$1', [c.user.id]);
    await expect(loginWithPassword(db, { email: 'third@example.com', password: PW, device: c.device })).rejects.toMatchObject({ code: 'account_suspended' });
  });

  it('create account: name and password are saved with the right code only; an existing account keeps its name', async () => {
    const signup = (code: string, extra: any = {}) => smartLogin(db, { kind: 'email', value: EMAIL, code, intent: 'organizer', next: '/app/new', name: '  Grace   Akello ', password: PW, ...extra });
    await requestCode(db, { kind: 'email', value: EMAIL });
    await expect(signup(lastCode(), { password: 'short' })).rejects.toMatchObject({ code: 'password_short' });
    const wrong = lastCode() === '000000' ? '000001' : '000000';
    await expect(signup(wrong)).rejects.toMatchObject({ code: 'wrong_code' });
    expect((await db.query('SELECT 1 FROM users')).length).toBe(0); // nothing is made before the email is proven
    const r = await signup(lastCode()); // the weak password did not use the code up
    if (r.portal !== 'organizer') throw new Error('portal');
    expect(r.redirect).toBe('/app/new');
    expect((await userFromToken(db, r.sessionToken))!).toMatchObject({ name: 'Grace Akello', has_password: true });
    expect('token' in (await loginWithPassword(db, { email: EMAIL, password: PW, device: r.deviceToken }))).toBe(true);
    // Signing up again with the same, proven email: same account, the password typed last counts.
    await requestCode(db, { kind: 'email', value: EMAIL });
    const again = await signup(lastCode(), { name: 'Someone Else', password: 'four green goats' });
    if (again.portal !== 'organizer') throw new Error('portal');
    expect((await db.query('SELECT name FROM users'))).toEqual([{ name: 'Grace Akello' }]);
    await expect(loginWithPassword(db, { email: EMAIL, password: PW, device: again.deviceToken })).rejects.toMatchObject({ code: 'wrong_login' });
  });

  it('refuses short and easy passwords', () => {
    expect(passwordProblem('short', EMAIL)).toBe('password_short');
    expect(passwordProblem('x'.repeat(20), EMAIL)).toBe('password_easy');
    expect(passwordProblem('Password123', EMAIL)).toBe('password_easy');
    expect(passwordProblem('ahadi2026', EMAIL)).toBe('password_easy');
    expect(passwordProblem('grace.nakato1', 'grace.nakato@example.com')).toBe('password_easy');
    expect(passwordProblem('ab1!'.repeat(40), EMAIL)).toBe('password_long');
    expect(passwordProblem(PW, EMAIL)).toBeNull();
  });
});
