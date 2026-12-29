import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makePglite, migrate, setDbForTests, type Db } from '@/lib/db';
import { newId, sha256 } from '@/lib/ids';
import { eventTotals, pledgeBalance, unbalancedJournals } from '@/lib/ledger';
import { signedMockWebhook } from '@/lib/payments/mock';
import { addDays, localDate, zonedTime } from '@/lib/time';
import { addMember, adminReassignOwner, createEvent, pledgeRows, publicEvent, transferOwnership, waitingTotals } from '@/lib/services/events';
import { createPledge, exportPledgerData, recordManualPayment } from '@/lib/services/pledges';
import { processWebhook, startPledgePayment } from '@/lib/services/payments';
import { requestPayout } from '@/lib/services/payouts';
import { runReminders } from '@/lib/services/jobs';
import { runRetention } from '@/lib/services/ops';
import { remindOwing, postUpdate } from '@/lib/services/engagement';
import { recordPledges } from '@/lib/services/committeePledges';
import { createSession, loginWithGoogleProfile, requestCode, userFromToken, verifyLoginCode } from '@/lib/services/auth';
import { sendStepUpCode, hasFreshStepUp, verifyStepUp } from '@/lib/services/stepUp';
import { setAdminRole } from '@/lib/services/adminTeam';
import { changeAccountEmail } from '@/lib/services/accounts';
import { canViewPledge, openPledgerSession, savedSummary } from '@/lib/services/pledgerAccess';
import { answerConfirm, askForLink, confirmByCommittee, confirmView, replacePledgeLink } from '@/lib/services/pledgeConfirm';
import { dismissCard, finishTask, openTask, sentHistory, stopReminders, todoCards, todoCount } from '@/lib/services/messageTasks';
import { approveInvite, cancelInvite, claimInvite, createInvite, inviteView } from '@/lib/services/memberInvites';
import { addPayoutNumber, decidePayoutNumber, numbersToCheck } from '@/lib/services/payoutNumbers';
import { forgetSaved, savePledge, savedPledgeIds } from '@/lib/services/savedPledges';
import { adminAlert, sendAdminAlerts } from '@/lib/services/adminAlerts';
import { sendMorningSummaries } from '@/lib/services/morningSummary';
import { humanCheck } from '@/lib/turnstile';

/** PHONE_MESSAGES=manual: email login, no pledger codes, messages sent by hand. Numbers refer to the acceptance list. */
let db: Db;
let mails: { to: string[]; subject: string; text: string }[];
let logs: string[];
const ENV = { ...process.env };

/** Pretend the email service is connected and remember what it was asked to send. */
function connectEmail(ok = true) {
  Object.assign(process.env, { EMAIL_PROVIDER: 'resend', RESEND_API_KEY: 'test', EMAIL_FROM: 'Ahadi <login@example.com>', OTP_SHOW_ON_SCREEN: 'false' });
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init: any) => {
    if (ok) mails.push(JSON.parse(init.body));
    return new Response(JSON.stringify(ok ? { id: 'x' } : { message: 'down' }), { status: ok ? 200 : 500 });
  }));
}
const codeOf = (m: { subject: string }) => m.subject.match(/\d{6}/)![0];

async function mkUser(email: string, extra: { admin?: string; name?: string } = {}) {
  const [u] = await db.query(`INSERT INTO users(id, email, email_verified_at, name, is_admin, admin_role) VALUES ($1,$2,now(),$3,$4,$5) RETURNING *`,
    [newId('usr'), email, extra.name ?? null, !!extra.admin, extra.admin ?? null]);
  return u;
}
const mkEvent = (owner: any, type: any = 'wedding') =>
  createEvent(db, owner.id, { type, title: `Test ${type}`, eventDate: null, targetAmount: 1_000_000, story: '', coverFileId: null, details: {}, urgent: false });
async function pledge(eventId: string, phone: string, amount: number, extra: any = {}) {
  return (await createPledge(db, { eventId, name: 'Sarah Nakato', phone, amount, message: 'Congrats', anonymous: false, payPlan: 'later', dueDate: addDays(localDate(), 10), consent: true, ...extra })).pledge;
}
async function payMock(token: string, amount: number, phone = '+256772000999') {
  const p = await startPledgePayment(db, { pledgeToken: token, amount, method: 'mtn', phone, coverFee: true, tip: 0, idempotencyKey: newId('k') });
  const [tx] = await db.query(`SELECT * FROM mock_transactions WHERE reference=$1`, [p.id]);
  await db.query(`UPDATE mock_transactions SET status='succeeded' WHERE ref=$1`, [tx.ref]);
  const { body, headers } = signedMockWebhook({ id: `${tx.ref}:succeeded`, kind: 'collection', reference: p.id, ref: tx.ref, status: 'succeeded', amount: Number(tx.amount), currency: 'UGX' });
  await processWebhook(db, 'mock', body, headers);
  return p;
}
const confirmToken = (text: string) => text.match(/\/c\/([a-z0-9]{32})/)![1]!;
async function open(eventId: string, user: any, pledgeId: string, force = false) {
  const r = await openTask(db, eventId, user, pledgeId, force);
  if (!('text' in r)) throw new Error(JSON.stringify(r));
  return r;
}

beforeEach(async () => {
  db = await makePglite();
  await migrate(db);
  setDbForTests(db);
  mails = [];
  logs = [];
  process.env = { ...ENV, OTP_SHOW_ON_SCREEN: 'true', ADMIN_PHONES: '0700000001', ADMIN_EMAILS: 'boss@example.com' };
  delete process.env.PHONE_MESSAGES; // manual is the default
  for (const k of ['log', 'error', 'warn'] as const) vi.spyOn(console, k).mockImplementation((...a) => { logs.push(a.map(String).join(' ')); });
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); process.env = { ...ENV }; });

describe('email login', () => {
  it('1: an email code and Google with the same address are one account', async () => {
    const c = await requestCode(db, { kind: 'email', value: 'Grace@Example.com' });
    const a = await verifyLoginCode(db, { kind: 'email', value: 'grace@example.com', code: c.devCode! });
    const b = await loginWithGoogleProfile(db, { sub: 'g1', email: 'grace@example.com', emailVerified: true, name: 'Grace' });
    expect(b.userId).toBe(a.userId);
    expect((await db.query('SELECT 1 FROM users')).length).toBe(1);
  });

  it('2: the first code still works after a second was asked for; using one cancels the rest', async () => {
    connectEmail();
    const v = { kind: 'email' as const, value: 'a@example.com' };
    await requestCode(db, v);
    await requestCode(db, v);
    const [first, second] = mails.map(codeOf);
    await verifyLoginCode(db, { ...v, code: first! });
    await expect(verifyLoginCode(db, { ...v, code: second! })).rejects.toMatchObject({ code: 'expired_code' });
  });

  it('codes last 10 minutes, and a failed email says so and leaves no code behind', async () => {
    const v = { kind: 'email' as const, value: 'a@example.com' };
    const c = await requestCode(db, v);
    await db.query(`UPDATE otp_codes SET expires_at = expires_at - interval '9 minutes 50 seconds'`);
    await verifyLoginCode(db, { ...v, code: c.devCode! });
    connectEmail(false);
    await expect(requestCode(db, v)).rejects.toMatchObject({ code: 'send_failed' });
    expect((await db.query(`SELECT 1 FROM otp_codes WHERE used_at IS NULL`)).length).toBe(0);
  });

  it('3: repeated requests are stopped per address and per internet connection, in the database', async () => {
    connectEmail();
    for (let i = 0; i < 5; i++) await requestCode(db, { kind: 'email', value: 'one@example.com', ip: '1.1.1.1' });
    await expect(requestCode(db, { kind: 'email', value: 'one@example.com', ip: '2.2.2.2' })).rejects.toMatchObject({ code: 'too_many_codes' });
    for (let i = 0; i < 5; i++) await requestCode(db, { kind: 'email', value: `n${i}@example.com`, ip: '1.1.1.1' });
    await expect(requestCode(db, { kind: 'email', value: 'new@example.com', ip: '1.1.1.1' })).rejects.toMatchObject({ code: 'too_many_codes' });
    expect(mails.length).toBe(10);
    const rows = await db.query('SELECT key_hash FROM request_limits');
    expect(JSON.stringify(rows)).not.toContain('example.com');
  });

  it('daily email limit: optional emails stop first, staff are warned, then login says so honestly', async () => {
    connectEmail();
    process.env.ADMIN_ALERT_EMAILS = 'boss@example.com';
    const fill = (n: number) => db.query(`INSERT INTO messages_log(id, channel, recipient, body, purpose, status) SELECT 'x'||g||random(), 'email', 'x', 'x', 'otp_login', 'sent' FROM generate_series(1,$1::int) g`, [n]);
    await fill(60);
    await adminAlert(db, { kind: 't', key: 't1', line: 'Something', path: '/admin' });
    expect(mails.length).toBe(0); // optional ones wait
    await fill(25);
    await requestCode(db, { kind: 'email', value: 'a@example.com' });
    expect(mails.length).toBe(1); // login codes still go
    expect((await db.query(`SELECT 1 FROM admin_alerts WHERE kind='email_limit'`)).length).toBe(1);
    await fill(15);
    await expect(requestCode(db, { kind: 'email', value: 'a@example.com' })).rejects.toMatchObject({ code: 'email_limit_today' });
  });

  it('a live site without an email service refuses instead of pretending', async () => {
    process.env.OTP_SHOW_ON_SCREEN = 'false';
    vi.stubEnv('NODE_ENV', 'production');
    await expect(requestCode(db, { kind: 'email', value: 'a@example.com' })).rejects.toMatchObject({ code: 'email_not_set_up' });
    vi.unstubAllEnvs();
  });

  it('4: a number from ADMIN_PHONES gives nothing, and no code is ever made for a phone', async () => {
    for (const purpose of ['login', 'add_phone', 'pledger', 'step_up'] as const) {
      await expect(requestCode(db, { kind: 'phone', value: '0700000001', purpose })).rejects.toMatchObject({ code: 'phone_codes_off' });
    }
    const u = await mkUser('nobody@example.com');
    await db.query(`UPDATE users SET contact_phone='+256700000001', phone='+256700000001' WHERE id=$1`, [u.id]);
    const c = await requestCode(db, { kind: 'email', value: 'nobody@example.com' });
    await verifyLoginCode(db, { kind: 'email', value: 'nobody@example.com', code: c.devCode! });
    expect((await db.query('SELECT 1 FROM users WHERE is_admin')).length).toBe(0);
  });

  it('the first super admin comes from ADMIN_EMAILS, only once the address is proven', async () => {
    await expect(loginWithGoogleProfile(db, { sub: 'x', email: 'boss@example.com', emailVerified: false, name: null })).rejects.toMatchObject({ code: 'google_no_email' });
    const c = await requestCode(db, { kind: 'email', value: 'boss@example.com' });
    await verifyLoginCode(db, { kind: 'email', value: 'boss@example.com', code: c.devCode! });
    const [u] = await db.query(`SELECT admin_role FROM users WHERE email='boss@example.com'`);
    expect(u.admin_role).toBe('super');
  });

  it('16: a shared phone gets a short session that is marked as shared', async () => {
    const u = await mkUser('a@example.com');
    const shared = await userFromToken(db, await createSession(db, u.id, { shared: true }));
    const own = await userFromToken(db, await createSession(db, u.id));
    expect([shared.session_shared, own.session_shared]).toEqual([true, false]);
    const [s] = await db.query(`SELECT MAX(expires_at) FILTER (WHERE shared) < now() + interval '13 hours' AS short, MAX(expires_at) FILTER (WHERE NOT shared) > now() + interval '29 days' AS long FROM sessions`);
    expect(s).toMatchObject({ short: true, long: true });
  });

  it('"Confirm it\'s you" goes to the email even when the account has a phone', async () => {
    connectEmail();
    const u = await mkUser('a@example.com');
    await db.query(`UPDATE users SET phone='+256772000001' WHERE id=$1`, [u.id]);
    const token = await createSession(db, u.id);
    await sendStepUpCode(db, { ...u, phone: '+256772000001' });
    expect(mails[0]!.to).toEqual(['a@example.com']);
    await verifyStepUp(db, { ...u, phone: '+256772000001' }, token, codeOf(mails[0]!));
    expect(await hasFreshStepUp(db, token)).toBe(true);
  });

  it('staff are added by email; the role works when they log in with it', async () => {
    const boss = await mkUser('boss@example.com', { admin: 'super' });
    await expect(setAdminRole(db, boss.id, '0772123456', 'support')).rejects.toMatchObject({ code: 'invalid_email' });
    await setAdminRole(db, boss.id, 'Joan@Example.com', 'finance');
    const c = await requestCode(db, { kind: 'email', value: 'joan@example.com' });
    const { userId } = await verifyLoginCode(db, { kind: 'email', value: 'joan@example.com', code: c.devCode! });
    expect((await db.query('SELECT admin_role FROM users WHERE id=$1', [userId]))[0].admin_role).toBe('finance');
  });

  it('change email: ends logins, drops the old Google login, tells the old address, pauses withdrawals', async () => {
    connectEmail();
    const boss = await mkUser('boss@example.com', { admin: 'super' });
    const u = await mkUser('old@example.com');
    const other = await mkUser('new-owner@example.com');
    const e = await mkEvent(u);
    await db.query(`UPDATE users SET google_sub='g-old' WHERE id=$1`, [u.id]);
    const token = await createSession(db, u.id);
    await expect(changeAccountEmail(db, boss.id, u.id, 'new@example.com', 'short')).rejects.toMatchObject({ code: 'reason_required' });
    await expect(changeAccountEmail(db, boss.id, boss.id, 'x@example.com', 'my own account please')).rejects.toMatchObject({ code: 'cannot_change_self' });
    await expect(changeAccountEmail(db, boss.id, u.id, 'boss@example.com', 'called and checked details')).rejects.toMatchObject({ code: 'email_in_use' });
    expect((await changeAccountEmail(db, boss.id, u.id, 'new@example.com', 'called and checked details')).oldTold).toBe(true);
    expect(mails.at(-1)!.to).toEqual(['old@example.com']);
    expect(await userFromToken(db, token)).toBeNull();
    const thief = await loginWithGoogleProfile(db, { sub: 'g-old', email: 'old@example.com', emailVerified: true, name: null });
    expect(thief.userId).not.toBe(u.id);
    await db.query(`INSERT INTO payout_accounts(id, user_id, kind, label, phone, verified) VALUES ('pa1',$1,'mobile_money','x','+256772000001',true)`, [u.id]);
    const p = await pledge(e.id, '0772111001', 50000);
    await payMock(p.access_token, 50000);
    await expect(requestPayout(db, { eventId: e.id, userId: u.id, accountId: 'pa1', amount: 1000 })).rejects.toThrow('payouts_paused');
    await db.query(`INSERT INTO event_members(event_id, user_id, role) VALUES ($1,$2,'treasurer')`, [e.id, other.id]);
    await expect(transferOwnership(db, e.id, u.id, other.id)).rejects.toMatchObject({ code: 'payouts_paused' });
  });
});

describe('committee invites', () => {
  it('14: no access until the organizer approves; links work once, expire and can be cancelled', async () => {
    const o = await mkUser('o@example.com');
    const grace = await mkUser('grace@example.com', { name: 'Grace' });
    const bob = await mkUser('bob@example.com');
    const e = await mkEvent(o);
    await expect(addMember(db, e.id, o.id, '0772123456', 'treasurer')).rejects.toMatchObject({ code: 'use_invite' });
    const inv = await createInvite(db, e.id, o.id, 'Grace', 'treasurer');
    const token = inv.link.split('/').pop()!;
    expect(JSON.stringify(await db.query('SELECT * FROM member_invites'))).not.toContain(token);
    expect((await claimInvite(db, token, grace)).state).toBe('waiting');
    const member = () => db.query('SELECT role FROM event_members WHERE event_id=$1 AND user_id=$2', [e.id, grace.id]);
    expect(await member()).toEqual([]);
    await expect(claimInvite(db, token, bob)).rejects.toMatchObject({ code: 'invite_gone' });
    expect(await todoCount(db, e.id, o.id, 'owner')).toBe(1);
    await approveInvite(db, e.id, o.id, inv.id);
    expect((await member())[0].role).toBe('treasurer');
    expect((await inviteView(db, token, grace.id)).state).toBe('approved');

    const second = await createInvite(db, e.id, o.id, 'Bob', 'viewer');
    await cancelInvite(db, e.id, o.id, second.id);
    await expect(claimInvite(db, second.link.split('/').pop()!, bob)).rejects.toMatchObject({ code: 'invite_gone' });
    const third = await createInvite(db, e.id, o.id, 'Bob', 'viewer');
    await db.query(`UPDATE member_invites SET expires_at=now() - interval '1 minute' WHERE id=$1`, [third.id]);
    await expect(claimInvite(db, third.link.split('/').pop()!, bob)).rejects.toMatchObject({ code: 'invite_gone' });
  });

  it('account recovery hands an event to an email address', async () => {
    const boss = await mkUser('boss@example.com', { admin: 'super' });
    const o = await mkUser('o@example.com');
    const e = await mkEvent(o);
    await expect(adminReassignOwner(db, e.id, boss.id, '0772123456', 'lost everything, checked')).rejects.toMatchObject({ code: 'invalid_email' });
    await adminReassignOwner(db, e.id, boss.id, 'new@example.com', 'lost everything, checked');
    const [m] = await db.query(`SELECT u.email FROM event_members m JOIN users u ON u.id=m.user_id WHERE m.event_id=$1 AND m.role='owner'`, [e.id]);
    expect(m.email).toBe('new@example.com');
  });
});

describe('pledging without a login', () => {
  it('6: the same form sent twice, even at the same moment, makes one pledge', async () => {
    const e = await mkEvent(await mkUser('o@example.com'));
    const key = 'a'.repeat(32);
    const [a, b] = await Promise.all([pledge(e.id, '0772111001', 50000, { requestKey: key }), pledge(e.id, '0772111001', 50000, { requestKey: key })]);
    const c = await pledge(e.id, '0772111001', 50000, { requestKey: key });
    expect(new Set([a.id, b.id, c.id]).size).toBe(1);
    expect((await db.query('SELECT 1 FROM pledges')).length).toBe(1);
    expect((await db.query('SELECT 1 FROM message_tasks')).length).toBe(1);
    // The key alone, with another number, opens nothing.
    await expect(pledge(e.id, '0772111002', 50000, { requestKey: key })).rejects.toMatchObject({ code: 'duplicate' });
  });

  it('a second pledge on the same number reveals nothing and does not rename the person', async () => {
    const e = await mkEvent(await mkUser('o@example.com'));
    await pledge(e.id, '0772111001', 50000);
    const err = await pledge(e.id, '0772111001', 9000, { name: 'Someone Else' }).catch((x) => x);
    expect(err.code).toBe('duplicate');
    expect(err.extra).toBeUndefined();
    expect((await db.query('SELECT name FROM pledgers'))[0].name).toBe('Sarah Nakato');
  });

  it('8: only the link sent to the number confirms; the private link and opening the page never do', async () => {
    const o = await mkUser('o@example.com');
    const e = await mkEvent(o);
    const p = await pledge(e.id, '0772111001', 50000);
    expect(await waitingTotals(db, e.id)).toMatchObject({ count: 1, pledged: 50000 });
    const before = (await publicEvent(db, e.slug))!;
    expect(before.totals).toMatchObject({ pledged: 0, pledgeCount: 0 });
    // The list itself holds no private or confirm link.
    const [card] = await todoCards(db, e.id, o.id);
    expect(JSON.stringify(card)).not.toMatch(/\/[cp]\//);
    const m = await open(e.id, o, p.id);
    expect(m.wa.startsWith('https://wa.me/256772111001?text=')).toBe(true);
    expect(m.text).not.toContain(p.access_token);
    const token = confirmToken(m.text);
    expect(JSON.stringify(await db.query('SELECT * FROM pledge_confirm_links'))).not.toContain(token);
    for (let i = 0; i < 3; i++) expect((await confirmView(db, token))!.state).toBe('ask'); // previews
    await expect(answerConfirm(db, p.access_token, true)).rejects.toMatchObject({ code: 'not_found' });
    const r = await answerConfirm(db, token, true);
    expect(r).toMatchObject({ state: 'confirmed', pledgeToken: p.access_token });
    expect((await answerConfirm(db, token, true)).state).toBe('confirmed');
    expect((await publicEvent(db, e.slug))!.totals).toMatchObject({ pledged: 50000, pledgeCount: 1 });
    expect((await pledgeRows(db, e.id))[0]!.waiting).toBe(false);
  });

  it('9: "This is not me" stops it counting and tells the organizer', async () => {
    const o = await mkUser('o@example.com');
    const e = await mkEvent(o);
    const p = await pledge(e.id, '0772111001', 50000);
    const token = confirmToken((await open(e.id, o, p.id)).text);
    expect((await answerConfirm(db, token, false)).state).toBe('disputed');
    expect((await eventTotals(db, e.id)).pledged).toBe(0);
    expect(await unbalancedJournals(db)).toEqual([]);
    const cards = await todoCards(db, e.id, o.id);
    expect(cards.map((c) => c.kinds)).toEqual([['disputed']]);
    await dismissCard(db, e.id, o, cards[0]!.id);
    expect(await todoCards(db, e.id, o.id)).toEqual([]);
    // The real person can still pledge later, with a new private link.
    const again = await pledge(e.id, '0772111001', 20000);
    expect(again.access_token).not.toBe(p.access_token);
    expect((await waitingTotals(db, e.id)).pledged).toBe(20000);
  });

  it('pledges made before this version keep counting', async () => {
    const e = await mkEvent(await mkUser('o@example.com'));
    process.env.PHONE_MESSAGES = 'automatic';
    await pledge(e.id, '0772111001', 50000);
    delete process.env.PHONE_MESSAGES;
    expect((await waitingTotals(db, e.id)).count).toBe(0);
    expect((await publicEvent(db, e.slug))!.totals.pledged).toBe(50000);
  });

  it('a test payment never confirms a number, and money received always counts', async () => {
    const e = await mkEvent(await mkUser('o@example.com'));
    const p = await pledge(e.id, '0772111001', 50000);
    await payMock(p.access_token, 30000, '+256772111001');
    expect((await pledgeRows(db, e.id))[0]!.waiting).toBe(true);
    expect((await publicEvent(db, e.slug))!.totals).toMatchObject({ collected: 30000, pledged: 30000, outstanding: 0 });
  });

  it('a real payment from the same number does confirm it; from another number it does not', async () => {
    const e = await mkEvent(await mkUser('o@example.com'));
    for (const [phone, payer, want] of [['0772111001', '+256772111001', false], ['0772111002', '+256772999999', true]] as const) {
      const p = await pledge(e.id, phone, 50000);
      const pay = await startPledgePayment(db, { pledgeToken: p.access_token, amount: 50000, method: 'mtn', phone: payer, coverFee: true, tip: 0, idempotencyKey: newId('k') });
      await db.query(`UPDATE payments SET provider='dpo' WHERE id=$1`, [pay.id]);
      const { applyGatewayStatus } = await import('@/lib/services/payments');
      await applyGatewayStatus(db, pay.id, 'succeeded', { amount: Number(pay.charged_amount), currency: 'UGX' }, 'webhook');
      expect((await pledgeRows(db, e.id)).find((r) => r.id === p.id)!.waiting).toBe(want);
    }
  });

  it('"I know this person" is recorded with a name; the message then carries the private link', async () => {
    const o = await mkUser('o@example.com', { name: 'Olive' });
    const e = await mkEvent(o);
    const p = await pledge(e.id, '0772111001', 50000);
    await confirmByCommittee(db, e.id, p.id, o.id);
    const [row] = await db.query('SELECT confirmed_via, confirmed_by FROM pledges');
    expect(row).toEqual({ confirmed_via: 'committee', confirmed_by: o.id });
    expect((await open(e.id, o, p.id)).text).toContain(`/p/${p.access_token}`);
  });

  it('7: asking for a link answers the same for known and unknown numbers, twice a day at most', async () => {
    const o = await mkUser('o@example.com');
    const e = await mkEvent(o);
    const p = await pledge(e.id, '0772111001', 50000);
    await db.query(`UPDATE message_tasks SET status='sent'`);
    expect(await askForLink(db, '0772111001')).toBeUndefined();
    expect(await askForLink(db, '0772999999')).toBeUndefined();
    expect((await todoCards(db, e.id, o.id)).map((c) => c.kinds)).toEqual([['link']]);
    expect((await open(e.id, o, p.id)).text).toContain(`/p/${p.access_token}`);
    await askForLink(db, '0772111001');
    await askForLink(db, '0772111001');
    const [{ n }] = await db.query(`SELECT COUNT(*)::int AS n FROM request_limits WHERE kind='ask_link' AND key_hash=$1`, [sha256('ask_link:+256772111001')]);
    expect(n).toBe(2);
  });

  it('the private link opens one pledge; an old phone visit opens nothing; replacing the link kills the old one', async () => {
    const o = await mkUser('o@example.com');
    const e = await mkEvent(o);
    const p = await pledge(e.id, '0772111001', 50000);
    const visit = await openPledgerSession(db, '+256772111001');
    expect(await canViewPledge(db, visit, p.access_token)).toBe(true);
    expect(await canViewPledge(db, visit, 'x'.repeat(24))).toBe(false);
    await replacePledgeLink(db, e.id, p.id, o.id);
    expect(await canViewPledge(db, null, p.access_token)).toBe(false);
    await expect(exportPledgerData(db, p.access_token)).rejects.toMatchObject({ code: 'not_found' });
    expect((await todoCards(db, e.id, o.id))[0]!.kinds).toEqual(['welcome', 'link']);
  });

  it('"My pledges" belongs to one phone and can be removed from it', async () => {
    const e = await mkEvent(await mkUser('o@example.com'));
    const p = await pledge(e.id, '0772111001', 50000);
    const cookie = await savePledge(db, null, p.id);
    expect(await savePledge(db, 'made-up', p.id)).not.toBe('made-up');
    expect((await savedSummary(db, await savedPledgeIds(db, cookie))).items.map((i) => i.token)).toEqual([p.access_token]);
    await forgetSaved(db, cookie, p.access_token);
    expect(await savedPledgeIds(db, cookie)).toEqual([]);
    expect(await savedPledgeIds(db, 'guess')).toEqual([]);
  });

  it('an unusual number of unconfirmed pledges is flagged once, and nobody is blocked', async () => {
    const o = await mkUser('o@example.com');
    const e = await mkEvent(o);
    await db.query(`INSERT INTO settings(key, value) VALUES ('unconfirmed_alert_count','3')`);
    for (let i = 1; i <= 5; i++) await pledge(e.id, `077211100${i}`, 1000);
    expect((await db.query(`SELECT 1 FROM reports WHERE reason LIKE 'many_unconfirmed%'`)).length).toBe(1);
    expect((await todoCards(db, e.id, o.id)).filter((c) => c.info).length).toBe(1);
  });
});

describe('the to-do list', () => {
  /** An event with one confirmed pledge whose reminder is due. */
  async function due(phone = '0772111001') {
    const o = await mkUser(`o${newId('x')}@example.com`, { name: 'Olive' });
    const e = await mkEvent(o);
    const p = await pledge(e.id, phone, 50000);
    await db.query(`UPDATE message_tasks SET status='sent', done_at=now() - interval '1 day' WHERE pledge_id=$1`, [p.id]);
    return { o, e, p, at: zonedTime(addDays(p.due_date, 1), 12) };
  }

  it('10 + 11: reminders become tasks once, and are "sent" only after someone says so', async () => {
    const { o, e, p, at } = await due();
    await Promise.all([runReminders(db, at), runReminders(db, at)]);
    await runReminders(db, at);
    const tasks = await db.query(`SELECT reminder_id FROM message_tasks WHERE kind='reminder'`);
    expect(new Set(tasks.map((t) => t.reminder_id)).size).toBe(tasks.length);
    const state = async () => (await db.query(`SELECT DISTINCT status FROM reminders WHERE send_at <= $1`, [at.toISOString()])).map((r) => r.status);
    expect(await state()).toEqual(['queued']);
    expect((await db.query(`SELECT 1 FROM messages_log`)).length).toBe(0);
    const m = await open(e.id, o, p.id);
    expect(m.text).toContain('Reply STOP');
    await finishTask(db, e.id, o, m.taskIds, 'later');
    expect((await db.query(`SELECT 1 FROM message_tasks WHERE status='sent' AND kind='reminder'`)).length).toBe(0);
    const again = await open(e.id, o, p.id);
    await finishTask(db, e.id, o, again.taskIds, 'sent');
    expect(await state()).toEqual(['sent']);
    expect((await sentHistory(db, e.id)).get(p.id)![0]).toMatchObject({ kind: 'reminder', by: 'Olive' });
  });

  it('12: someone who paid, opted out, or whose event closed gets no reminder, and we say why', async () => {
    const a = await due('0772111001');
    await runReminders(db, a.at);
    await payMock(a.p.access_token, 50000);
    expect((await todoCards(db, a.e.id, a.o.id)).map((c) => c.kinds)).toEqual([['thanks']]);
    await db.query(`UPDATE message_tasks SET status='sent' WHERE kind='thanks'`);
    expect(await openTask(db, a.e.id, a.o, a.p.id)).toEqual({ gone: 'paid' });
    const b = await due('0772111002');
    await runReminders(db, b.at);
    await stopReminders(db, b.e.id, b.p.id, b.o.id);
    expect(await todoCards(db, b.e.id, b.o.id)).toEqual([]);
    expect((await remindOwing(db, b.e.id, b.o.id)).queued).toBe(0);
    const c = await due('0772111003');
    await runReminders(db, c.at);
    await db.query(`UPDATE events SET frozen=true WHERE id=$1`, [c.e.id]);
    expect(await openTask(db, c.e.id, c.o, c.p.id)).toEqual({ gone: 'event_inactive' });
  });

  it('13: a task opened by one person is reserved for 10 minutes; others see who and can take over', async () => {
    const { o, e, p, at } = await due();
    const grace = await mkUser('grace@example.com', { name: 'Grace' });
    await runReminders(db, at);
    const mine = await open(e.id, grace, p.id);
    expect(await openTask(db, e.id, o, p.id)).toEqual({ busy: 'Grace' });
    expect((await todoCards(db, e.id, o.id))[0]!.busy).toBe('Grace');
    expect((await todoCards(db, e.id, grace.id))[0]!.busy).toBeNull();
    await open(e.id, grace, p.id); // reopening your own is fine
    await db.query(`UPDATE message_tasks SET claimed_until=now() - interval '1 second'`);
    await open(e.id, o, p.id);
    await open(e.id, grace, p.id, true);
    await finishTask(db, e.id, grace, mine.taskIds, 'sent');
    await finishTask(db, e.id, o, mine.taskIds, 'sent'); // second "sent" changes nothing
    expect((await db.query(`SELECT 1 FROM audit_logs WHERE action='message.sent_by_hand' AND details->>'kind'='reminder'`)).length).toBe(mine.taskIds.length);
  });

  it('everything for one person goes in one message, in their language and the right tone', async () => {
    const o = await mkUser('o@example.com');
    const e = await mkEvent(o, 'funeral');
    const p = await pledge(e.id, '0772111001', 50000, { locale: 'sw' });
    await recordManualPayment(db, { pledgeId: p.id, amount: 10000, reason: 'cash', receiptRef: '', actor: o.id });
    await remindOwing(db, e.id, o.id);
    const cards = await todoCards(db, e.id, o.id);
    expect(cards.length).toBe(1);
    expect(cards[0]!.kinds.sort()).toEqual(['reminder', 'thanks', 'welcome']);
    const m = await open(e.id, o, p.id);
    expect(m.taskIds.length).toBe(3);
    expect(m.text).toContain('Asante');
    expect(m.text).toContain('Jibu STOP');
    expect(m.text).toContain('UGX 40,000');
    expect(m.text).not.toContain('{');
    expect(m.text).not.toContain('!'); // calm wording for a funeral
  });

  it('meeting pledges and updates send nothing by themselves', async () => {
    const o = await mkUser('o@example.com');
    const e = await mkEvent(o);
    await recordPledges(db, e.id, o.id, [{ name: 'Meeting Guest', phone: '0772111005', amount: 60000, paid: 20000 }], 'committee', { canRecordCash: true });
    const u = await postUpdate(db, e.id, o.id, { body: 'Halfway there', imageFileId: null, notifyPledgers: true });
    expect(u.notified).toBe(0);
    expect((await db.query('SELECT 1 FROM messages_log')).length).toBe(0);
    const [c] = await todoCards(db, e.id, o.id);
    const m = await open(e.id, o, c!.id);
    expect(m.text).toContain('UGX 20,000');
    await answerConfirm(db, confirmToken(m.text), false);
    expect((await eventTotals(db, e.id)).collected).toBe(0);
    expect((await db.query(`SELECT 1 FROM reports WHERE reason LIKE 'cash_disputed%'`)).length).toBe(1);
  });

  it('17: no code, private link or confirm link in the server log, message log, audit log or emails to staff', async () => {
    connectEmail();
    process.env.ADMIN_ALERT_EMAILS = 'boss@example.com';
    process.env.APP_SECRET = 'test-secret';
    vi.stubEnv('NODE_ENV', 'production');
    const o = await mkUser('o@example.com');
    const e = await mkEvent(o);
    const code = codeOf((await requestCode(db, { kind: 'email', value: 'o@example.com' }), mails[0]!));
    const p = await pledge(e.id, '0772111001', 50000);
    const token = confirmToken((await open(e.id, o, p.id)).text);
    await answerConfirm(db, token, true);
    await replacePledgeLink(db, e.id, p.id, o.id);
    const inv = (await createInvite(db, e.id, o.id, 'Grace', 'viewer')).link.split('/').pop()!;
    await addPayoutNumber(db, o.id, '0772111001', 'Olive Nakato');
    vi.unstubAllEnvs();
    const [{ access_token: fresh }] = await db.query('SELECT access_token FROM pledges');
    const written = JSON.stringify([logs, mails.slice(1), await db.query('SELECT * FROM audit_logs'), await db.query('SELECT * FROM messages_log'), await db.query('SELECT * FROM admin_alerts')]);
    for (const secret of [code, p.access_token, fresh, token, inv, '+256772111001', '772111001']) expect(written).not.toContain(secret);
    expect(mails.length).toBeGreaterThan(1);
  });
});

describe('withdrawal numbers and staff alerts', () => {
  it('15: only a number that staff checked can be used; a change waits 24 hours', async () => {
    const fin = await mkUser('fin@example.com', { admin: 'finance' });
    const o = await mkUser('o@example.com');
    const e = await mkEvent(o);
    const p = await pledge(e.id, '0772111001', 50000);
    await payMock(p.access_token, 50000);
    await addPayoutNumber(db, o.id, '0772000001', 'Olive Nakato');
    const [a] = await numbersToCheck(db);
    const ask = (id: string) => requestPayout(db, { eventId: e.id, userId: o.id, accountId: id, amount: 1000 });
    await expect(ask(a.id)).rejects.toThrow('account_not_verified');
    await expect(decidePayoutNumber(db, o.id, a.id, true, 'it is really me')).rejects.toMatchObject({ code: 'conflict_of_interest' });
    await decidePayoutNumber(db, fin.id, a.id, true, 'Called, name matches');
    await ask(a.id);
    await addPayoutNumber(db, o.id, '0772000002', 'Olive Nakato');
    const [b] = await numbersToCheck(db);
    await decidePayoutNumber(db, fin.id, b.id, true, 'Called, name matches');
    await expect(ask(b.id)).rejects.toThrow('account_waiting');
    await expect(ask(a.id)).rejects.toThrow('account_not_verified'); // replaced
    await db.query(`UPDATE payout_accounts SET usable_from=now() - interval '1 minute' WHERE id=$1`, [b.id]);
    await ask(b.id);
  });

  it('without online payment nothing can be paid, and the test gateway can not mark anything as paid', async () => {
    const { POST } = await import('@/app/api/webhooks/[provider]/route');
    const { paymentsOn } = await import('@/lib/payments');
    const e = await mkEvent(await mkUser('o@example.com'));
    const p = await pledge(e.id, '0772111001', 50000);
    const pay = await startPledgePayment(db, { pledgeToken: p.access_token, amount: 50000, method: 'mtn', phone: '+256772000999', coverFee: true, tip: 0, idempotencyKey: newId('k') });
    const [tx] = await db.query(`SELECT * FROM mock_transactions WHERE reference=$1`, [pay.id]);
    const { body, headers } = signedMockWebhook({ id: 'forged', kind: 'collection', reference: pay.id, ref: tx.ref, status: 'succeeded', amount: Number(tx.amount), currency: 'UGX' });
    for (const providers of ['none', '', 'zengapay']) {
      process.env.PAYMENT_PROVIDERS = providers;
      expect(paymentsOn()).toBe(false);
      const r = await POST(new Request('http://x/api/webhooks/mock', { method: 'POST', body, headers }), { params: Promise.resolve({ provider: 'mock' }) });
      expect(r.status).toBe(404);
      await expect(startPledgePayment(db, { pledgeToken: p.access_token, amount: 1000, method: 'mtn', phone: '+256772000999', coverFee: true, tip: 0, idempotencyKey: newId('k') })).rejects.toMatchObject({ code: 'no_provider' });
    }
    // A live site that forgot the setting has no payments either, instead of test ones.
    delete process.env.PAYMENT_PROVIDERS;
    vi.stubEnv('NODE_ENV', 'production');
    expect(paymentsOn()).toBe(false);
    vi.unstubAllEnvs();
    expect((await pledgeBalance(db, p.id)).paid).toBe(0);
  });

  it('staff are told when an event asks to be on the homepage', async () => {
    const o = await mkUser('o@example.com');
    await createEvent(db, o.id, { type: 'wedding', title: 'Homepage please', eventDate: null, targetAmount: null, story: '', coverFileId: null, details: {}, urgent: false, showOnHome: true });
    expect((await db.query(`SELECT kind FROM admin_alerts`)).map((r) => r.kind)).toEqual(['home']);
  });

  it('alerts close together become one email, and a failed one is kept for later', async () => {
    connectEmail();
    process.env.ADMIN_ALERT_EMAILS = 'boss@example.com';
    for (const k of ['a', 'b', 'b', 'c']) await adminAlert(db, { kind: 't', key: k, line: `Alert ${k}`, path: '/admin' });
    expect(mails.length).toBe(1);
    await db.query(`UPDATE admin_alerts SET emailed_at=now() - interval '11 minutes' WHERE emailed_at IS NOT NULL`);
    expect((await sendAdminAlerts(db)).sent).toBe(2);
    expect(mails[1]!.subject).toContain('2 things');
    connectEmail(false);
    await db.query(`UPDATE admin_alerts SET emailed_at=now() - interval '11 minutes'`);
    await adminAlert(db, { kind: 't', key: 'd', line: 'Alert d', path: '/admin' });
    expect((await db.query(`SELECT 1 FROM admin_alerts WHERE emailed_at IS NULL`)).length).toBe(1);
  });

  it('one morning email, only when something waits, and it can be turned off', async () => {
    connectEmail();
    const o = await mkUser('o@example.com');
    const e = await mkEvent(o);
    const eight = zonedTime(localDate(), 8);
    expect(await sendMorningSummaries(db, eight)).toBe(0);
    await pledge(e.id, '0772111001', 50000);
    expect(await sendMorningSummaries(db, zonedTime(localDate(), 5))).toBe(0);
    expect(await sendMorningSummaries(db, eight)).toBe(1);
    expect(await sendMorningSummaries(db, eight)).toBe(0);
    await db.query(`UPDATE users SET email_summary=false, summary_sent_on=NULL`);
    expect(await sendMorningSummaries(db, eight)).toBe(0);
    expect(mails.length).toBe(1);
  });

  it('the bot check is off without keys and strict with them', async () => {
    expect(await humanCheck(null, 'x')).toBe(true);
    Object.assign(process.env, { TURNSTILE_SITE_KEY: 'a', TURNSTILE_SECRET_KEY: 'b' });
    expect(await humanCheck(null, 'x')).toBe(false);
    vi.stubGlobal('fetch', vi.fn(async (_u: string, i: any) => new Response(JSON.stringify({ success: JSON.parse(i.body).response === 'good' }))));
    expect([await humanCheck('good', 'x'), await humanCheck('bad', 'x')]).toEqual([true, false]);
  });

  it('clean-up removes old limits and expired links, and money is untouched', async () => {
    const o = await mkUser('o@example.com');
    const e = await mkEvent(o);
    const p = await pledge(e.id, '0772111001', 50000);
    await open(e.id, o, p.id);
    await db.query(`INSERT INTO request_limits(kind, key_hash, at) VALUES ('x','y', now() - interval '3 days')`);
    await db.query(`UPDATE pledge_confirm_links SET expires_at=now() - interval '31 days'`);
    const r = await runRetention(db);
    expect(r).toMatchObject({ requestLimits: 1, confirmLinks: 1 });
    expect((await pledgeBalance(db, p.id)).pledged).toBe(50000);
  });
});
