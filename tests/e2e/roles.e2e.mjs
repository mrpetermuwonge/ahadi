/**
 * Role checks in a real browser, against the test copy started by scripts/e2e.mjs (seeded demo data).
 * Every role logs in like a person would and we check what it can see and what the server refuses.
 */
import { chromium } from 'playwright-core';

const ORGANIZER = 'sarah@example.com'; // Sarah & John's Wedding (has a treasurer)
const TREASURER = 'treasurer@example.com';
const SUPER = 'admin@example.com';
const FINANCE = 'finance@example.com'; // seeded demo staff
const TRUST = 'trust@example.com';
const HELPER = 'helper@example.com'; // created during the test
const SUPPORT = 'newsupport@example.com'; // created during the test

const J = { 'content-type': 'application/json' };

export async function runRoleTests(BASE) {
  const browser = await chromium.launch({
    channel: process.env.E2E_BROWSER === 'chrome' ? 'chrome' : 'msedge',
    headless: !process.env.E2E_HEADED,
  });
  const results = [];
  const test = async (name, fn) => {
    // Each test is a different visitor with its own address, like real people. (Ahadi allows 30 sign-in calls a
    // minute per address; one address for the whole suite would trip that security limit, which is working.)
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, baseURL: BASE, extraHTTPHeaders: { 'x-forwarded-for': `10.9.${results.length}.1` } });
    const page = await ctx.newPage();
    try {
      await page.goto('/login');
      await fn(page);
      results.push([true, name]);
      console.log(`  ✓ ${name}`);
    } catch (e) {
      results.push([false, name]);
      console.log(`  ✗ ${name}\n      ${String(e.message).split('\n').filter((l) => l.trim()).slice(0, 3).join('\n      ')}`);
      await page.screenshot({ path: `.data/e2e-fail-${results.length}.png` }).catch(() => {});
    } finally {
      await ctx.close();
    }
  };
  const expect = (cond, msg) => { if (!cond) throw new Error(msg); };

  /** Log in with the on-screen test code (same API calls the login page makes). */
  const login = (page, email) => page.evaluate(async ({ email, J }) => {
    const r = await (await fetch('/api/auth/request', { method: 'POST', headers: J, body: JSON.stringify({ kind: 'email', value: email }) })).json();
    const v = await fetch('/api/auth/verify', { method: 'POST', headers: J, body: JSON.stringify({ kind: 'email', value: email, code: r.devCode }) });
    return v.status;
  }, { email, J }).then((status) => { if (status !== 200) throw new Error(`login as ${email} refused (${status})`); return status; });
  /** "Confirm it's you" via the API (fresh code to the account's own email). */
  const stepUp = (page) => page.evaluate(async (J) => {
    const s = await (await fetch('/api/auth/step-up', { method: 'POST', headers: J, body: '{}' })).json();
    return (await fetch('/api/auth/step-up', { method: 'POST', headers: J, body: JSON.stringify({ code: s.devCode }) })).status;
  }, J);
  const post = (page, url, body) => page.evaluate(async ({ url, body, J }) => (await fetch(url, { method: 'POST', headers: J, body: JSON.stringify(body) })).status, { url, body, J });
  const eventId = async (page) => {
    await page.goto('/app');
    const href = await page.locator('a[href^="/app/e/evt_"]').filter({ hasText: 'Sarah' }).first().getAttribute('href');
    return href.match(/evt_[a-z0-9]+/)[0];
  };
  const tabs = (page) => page.locator('nav[aria-label="Event"] a').allInnerTexts();

  console.log('\nBrowser tests (roles):');

  await test('security headers are sent (CSP, no framing)', async (page) => {
    const r = await page.request.get('/');
    const h = r.headers();
    expect((h['content-security-policy'] ?? '').includes("frame-ancestors 'none'"), 'missing CSP');
    expect(h['x-frame-options'] === 'DENY', 'missing X-Frame-Options');
  });

  /** Fill the three pledge screens like a person would. Returns the number used. */
  const pledgeAs = async (page, name, { plan = 'later' } = {}) => {
    const phone = `0772 9${String(Date.now()).slice(-5)}`;
    await page.goto('/');
    await page.locator('a[href^="/e/sarah"]').first().click();
    await page.getByRole('button', { name: 'Pledge now' }).click();
    await page.getByRole('button', { name: '20k' }).click({ timeout: 15000 });
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByLabel('Your name').fill(name);
    await page.getByLabel('WhatsApp number').fill(phone);
    if (plan === 'now') await page.getByRole('radio', { name: /now/i }).first().check();
    else await page.locator('#pf-due').fill(new Date(Date.now() + 9 * 864e5).toISOString().slice(0, 10));
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByText('Is this your WhatsApp number?').waitFor();
    await page.locator('label', { hasText: 'I agree that Ahadi stores' }).locator('input').check();
    return phone;
  };

  await test('pledger: pledges and pays with no account, code or password', async (page) => {
    await pledgeAs(page, 'E2E Guest', { plan: 'now' });
    await page.getByRole('button', { name: /^Pay UGX/ }).click();
    await page.waitForURL(/\/pay\//);
    await page.getByRole('button', { name: 'Approve', exact: true }).click();
    await page.getByText('Payment received').waitFor({ timeout: 20000 });
  });

  await test('pledger: thank-you screen, saved on this phone, nothing on another phone, double tap makes one pledge', async (page) => {
    const started = Date.now();
    await pledgeAs(page, 'Double Tap');
    const btn = page.locator('form button.btn-accent');
    await btn.dblclick();
    await page.getByText('Thank you, Double').waitFor({ timeout: 15000 });
    expect(Date.now() - started < 60000, 'pledging took over a minute');
    const wa = await page.getByRole('link', { name: 'Save my link on WhatsApp' }).getAttribute('href');
    expect(/^https:\/\/wa\.me\/2567729\d{5}\?text=/.test(wa), `whatsapp link: ${wa}`);
    await page.goto('/my');
    await page.getByText('Pledges made or confirmed on this phone').waitFor();
    await page.locator('a[href^="/p/"]').first().waitFor();
    expect(await page.locator('a[href^="/p/"]').count() === 1, 'double tap made two pledges');
    await page.locator('a[href^="/p/"]').first().click();
    await page.getByText('Waiting to be confirmed').waitFor();
    expect(!/\+?256772|0772 9\d\d/.test(await page.locator('main').innerText()), 'full number on the pledge page');
    const link = page.url();
    expect((await page.request.get(link)).headers()['referrer-policy'] === 'no-referrer', 'private link leaks to other sites');
    // Someone who only has the private link can not confirm, export or delete.
    const token = link.split('/').pop();
    for (const a of ['confirm', 'dispute', 'delete']) expect((await post(page, `/api/p/${token}/${a}`, {})) === 403, `${a} allowed from the private link`);
    expect((await page.request.get(`/api/p/${token}/export`)).status() === 403, 'export allowed from the private link');
    await page.context().clearCookies();
    await page.goto('/my');
    await page.getByText('No pledges are saved on this phone').waitFor();
    const ask = (phone) => page.evaluate(async ({ phone, J }) => { const r = await fetch('/api/pledger/ask-link', { method: 'POST', headers: J, body: JSON.stringify({ phone }) }); return `${r.status} ${await r.text()}`; }, { phone, J });
    expect((await ask('0751222333')) === (await ask('0799999999')), 'asking for a link tells known numbers apart');
  });

  await test('to-do list: organizer sends the welcome, only "Yes, sent" finishes it, the pledger confirms from that link', async (page) => {
    await pledgeAs(page, 'Confirm Me');
    await page.locator('form button.btn-accent').click();
    await page.getByText('Thank you, Confirm').waitFor({ timeout: 15000 });
    await login(page, ORGANIZER);
    const id = await eventId(page);
    await page.goto(`/app/e/${id}/todo`);
    const card = page.locator('li.card', { hasText: 'Confirm Me' });
    await card.getByRole('button', { name: 'Open' }).click();
    const href = await card.getByRole('link', { name: 'Send on WhatsApp' }).getAttribute('href');
    const text = decodeURIComponent(href.split('?text=')[1]);
    const confirm = text.match(/\/c\/[a-z0-9]{32}/)[0];
    await page.context().route('https://wa.me/**', (r) => r.fulfill({ body: 'WhatsApp' }));
    const [popup] = await Promise.all([page.waitForEvent('popup'), card.getByRole('link', { name: 'Send on WhatsApp' }).click()]);
    await popup.close();
    await page.getByText('Did you send it?').waitFor();
    await page.getByRole('button', { name: 'Not yet' }).click();
    await card.getByRole('button', { name: 'Open' }).waitFor();
    await card.getByRole('button', { name: 'Open' }).click();
    await card.getByRole('button', { name: 'Copy' }).click().catch(() => {});
    await page.getByText('Did you send it?').waitFor({ timeout: 3000 }).catch(async () => { const [p2] = await Promise.all([page.waitForEvent('popup'), card.getByRole('link', { name: 'Send on WhatsApp' }).click()]); await p2.close(); });
    await page.getByRole('button', { name: 'Yes, sent' }).click();
    await card.waitFor({ state: 'detached', timeout: 15000 });
    // Opening the link (like a WhatsApp preview) confirms nothing; the button does.
    await page.goto(confirm);
    await page.goto(confirm);
    await page.getByRole('button', { name: 'Yes, this is my pledge' }).click();
    await page.getByText('Your pledge is confirmed').waitFor();
    await page.getByRole('link', { name: 'Open my pledge' }).click();
    await page.waitForURL(/\/p\//);
    expect(!(await page.getByText('Waiting to be confirmed').count()), 'still waiting after confirming');
  });

  await test('login page: email only; stays logged in on every page (also a shared phone) until logging out', async (page) => {
    for (const shared of [true, false]) {
      await page.goto('/login');
      expect(!(await page.getByText('Get a code on WhatsApp').count()), 'phone login still offered');
      await page.getByRole('button', { name: 'Forgot password?' }).click();
      await page.getByLabel('Email address').fill(ORGANIZER);
      if (shared) await page.getByLabel(/This is a shared phone/).check();
      await page.getByRole('button', { name: 'Email me a code' }).click();
      const code = (await page.locator('text=/Test code/').first().innerText()).match(/(\d{6})/)[1];
      if (shared) await page.reload(); // like coming back from the email app
      await page.getByLabel('Enter the 6-digit code').fill(code);
      await page.locator('form button.btn-primary').click();
      await page.waitForURL(/\/app/);
      const cookie = (await page.context().cookies()).find((c) => c.name === 'ahadi_session');
      expect(shared ? cookie.expires === -1 : cookie.expires > Date.now() / 1000 + 86400 * 25, `cookie lifetime (shared: ${shared})`);
      const id = await eventId(page);
      const slug = (await page.goto(`/app/e/${id}`), await page.getByRole('link', { name: 'View', exact: true }).getAttribute('href'));
      for (const p of ['/', '/help', '/my', '/terms', '/privacy', slug]) {
        await page.goto(p);
        await page.getByRole('button', { name: 'Your account' }).waitFor({ timeout: 10_000 });
      }
      await page.goto('/login'); // nothing to log in to: straight on
      await page.waitForURL(/\/app$/);
      await page.goto('/');
      await page.getByRole('button', { name: 'Your account' }).click();
      await page.locator('header').getByRole('button', { name: 'Log out' }).click();
      await page.getByRole('link', { name: 'Log in', exact: true }).first().waitFor();
      expect(!(await page.getByRole('button', { name: 'Your account' }).count()), 'still shown as logged in');
      await page.goto('/app');
      await page.waitForURL(/\/login/);
    }
  });

  await test('Back: previous Ahadi page in public, one level up in the dashboard, never into the login form', async (page) => {
    const back = () => page.getByRole('link', { name: 'Back', exact: true }).click();
    await page.goto('/help'); // opened from outside: nowhere to go back to
    await back();
    await page.waitForURL((u) => u.pathname === '/');
    const slug = await page.locator('#happening a[href^="/e/"]').first().getAttribute('href');
    await page.goto(slug);
    await page.locator('header a[href^="/help"]').click();
    await page.waitForURL(/\/help/);
    await page.locator('footer a[href="/terms"]').click();
    await page.waitForURL(/\/terms/);
    await back();
    await page.waitForURL(/\/help/);
    await back();
    await page.waitForURL((u) => u.pathname === slug);
    await back();
    await page.waitForURL((u) => u.pathname === '/');
    await login(page, ORGANIZER);
    const id = await eventId(page);
    await page.goto(`/app/e/${id}/share`);
    for (const to of [`/app/e/${id}`, '/app', '/']) { await back(); await page.waitForURL((u) => u.pathname === to); }
    await page.goto('/app/account/password');
    for (const to of ['/app/account', '/app']) { await back(); await page.waitForURL((u) => u.pathname === to); }
    await page.goto('/app/new');
    await page.getByRole('button', { name: 'Back' }).click();
    await page.waitForURL(/\/app$/);
  });

  await test('share an event straight from the homepage: window with every place, QR code, link; Escape closes it', async (page) => {
    await page.goto('/');
    const card = page.locator('#happening [aria-roledescription="slide"]').first();
    const href = await card.locator('a').getAttribute('href');
    await card.getByRole('button', { name: /^Share / }).click();
    expect(new URL(page.url()).pathname === '/', 'the share button opened the event');
    const w = page.getByRole('dialog', { name: 'Share this event' });
    await w.waitFor();
    for (const n of ['WhatsApp', 'Facebook', 'X', 'Telegram', 'LinkedIn', 'Reddit', 'Email']) expect(await w.getByRole('link', { name: n, exact: true }).count() === 1, `no ${n}`);
    const wa = await w.getByRole('link', { name: 'WhatsApp' }).getAttribute('href');
    expect(decodeURIComponent(wa).endsWith(href), `WhatsApp link: ${wa}`);
    await w.getByRole('button', { name: 'Show QR code' }).click();
    expect(await w.getByAltText('QR code of this event').evaluate(async (i) => { await i.decode(); return i.naturalWidth > 0; }), 'QR code missing');
    await page.keyboard.press('Escape');
    await w.waitFor({ state: 'detached' });
    await page.goto(href);
    await page.getByRole('button', { name: 'Share', exact: true }).click();
    await page.getByRole('dialog', { name: 'Share this event' }).waitFor();
  });

  await test('organizer share page offers every place, not only WhatsApp', async (page) => {
    await login(page, ORGANIZER);
    const id = await eventId(page);
    await page.goto(`/app/e/${id}/share`);
    for (const n of ['WhatsApp', 'Facebook', 'X', 'Telegram', 'LinkedIn', 'Reddit', 'Email']) await page.getByRole('link', { name: n, exact: true }).waitFor({ timeout: 10_000 });
    expect(await page.getByRole('button', { name: 'Download card' }).count() === 1, 'pledge card missing');
  });

  await test('create account, then log in: name and password at sign-up, code proves the email, code again on a new browser, wrong password refused', async (page) => {
    const email = `pw${Date.now()}@example.com`;
    const testCode = async (p) => (await p.locator('text=/Test code/').first().innerText()).match(/(\d{6})/)[1];
    await page.goto('/');
    await page.getByRole('link', { name: /Start an event/ }).first().click();
    await page.waitForURL(/\/signup\?next=/);
    await page.goto('/login?next=/app/account');
    await page.getByRole('link', { name: 'Create account' }).click();
    await page.waitForURL(/\/signup\?next=/);
    await page.getByLabel('Your name').fill('Grace Akello');
    await page.getByLabel('Email address').fill(email);
    await page.locator('#password').fill('password123');
    await page.getByRole('button', { name: 'Create account' }).click();
    await page.getByText('too easy to guess').waitFor();
    await page.locator('#password').fill('three blue goats');
    await page.getByRole('button', { name: 'Create account' }).click();
    await page.getByLabel('Enter the 6-digit code').fill(await testCode(page));
    await page.locator('form button.btn-primary').click();
    await page.waitForURL(/\/app\/account$/); // no extra password page
    await page.getByRole('link', { name: 'Change password' }).waitFor();
    expect((await page.locator('body').innerText()).includes('Grace Akello'), 'name not saved');
    const logIn = async (p, pw) => { await p.goto('/login'); await p.getByLabel('Email address').fill(email); await p.locator('#password').fill(pw); await p.locator('form button.btn-primary').click(); };
    await post(page, '/api/auth/logout', {});
    await logIn(page, 'not this one');
    await page.getByText('The email or password is not right').waitFor();
    await logIn(page, 'three blue goats');
    await page.waitForURL(/\/app$/);
    await page.goBack(); // the login form is not in the way
    expect(!page.url().includes('/login'), 'Back led to the login form');
    const other = await page.context().browser().newContext({ baseURL: new URL(page.url()).origin });
    const p2 = await other.newPage();
    await logIn(p2, 'three blue goats');
    await p2.getByLabel('Enter the 6-digit code').fill(await testCode(p2));
    await p2.locator('form button.btn-primary').click();
    await p2.waitForURL(/\/app$/);
    await other.close();
  });

  await test('organizer: all tabs, exports; no cash form because the event has a treasurer', async (page) => {
    expect((await login(page, ORGANIZER)) === 200, 'login failed');
    const id = await eventId(page);
    await page.goto(`/app/e/${id}`);
    const t = await tabs(page);
    expect(t.includes('Settings') && t.includes('Withdraw') && t.includes('Ledger'), `tabs: ${t}`);
    await page.getByText('Your role: Organizer').first().waitFor({ timeout: 10_000 });
    expect(await page.locator('a[href*="/export?format=csv"]').count() === 1, 'exports missing');
    await page.goto(`/app/e/${id}/ledger`);
    expect(await page.getByRole('button', { name: 'Record payment' }).count() === 0, 'organizer can record cash');
    expect((await post(page, `/api/events/${id}/manual-payment`, {})) === 403, 'cash API not refused');
    expect((await post(page, `/api/events/${id}/request-payout`, { accountId: 'x', amount: 1000 })) === 401, 'withdrawal without fresh code');
  });

  await test('organizer invites a helper: link, own email, approval with a fresh code', async (page) => {
    await login(page, ORGANIZER);
    const id = await eventId(page);
    expect((await post(page, `/api/events/${id}/add-member`, { phone: HELPER, role: 'viewer' })) === 401, 'no step-up asked');
    // A typed number is never enough: people are invited with a link, and get in only after approval.
    const invite = await page.evaluate(async ({ id, J }) => (await (await fetch(`/api/events/${id}/invite-create`, { method: 'POST', headers: J, body: JSON.stringify({ name: 'Helper', role: 'viewer' }) })).json()), { id, J });
    const path = new URL(invite.link).pathname;
    await login(page, HELPER);
    await page.goto(path);
    await page.getByRole('button', { name: 'Join' }).click();
    await page.getByText('The organizer must approve you now').waitFor();
    for (const p of ['', '/todo', '/committee', '/payouts', '/ledger']) {
      const html = await (await page.request.get(`/app/e/${id}${p}`)).text();
      expect(!/David Kato|Kwanjula|Your role|treasurer@example/.test(html), `event visible before approval: ${p}`);
    }
    expect((await page.request.get(`/api/events/${id}/export?format=csv`)).status() === 403, 'export before approval');
    expect((await post(page, `/api/events/${id}/todo-open`, { id: 'x' })) === 403, 'to-do before approval');
    await login(page, ORGANIZER);
    expect((await post(page, `/api/events/${id}/invite-approve`, { inviteId: invite.id })) === 401, 'approve without a fresh code');
    await stepUp(page);
    await page.goto(`/app/e/${id}/committee`);
    await page.getByRole('button', { name: 'Approve' }).click();
    await page.getByRole('button', { name: 'Approve' }).waitFor({ state: 'detached' });
  });

  await test('treasurer: money tabs only; settings refused; can record cash', async (page) => {
    await login(page, TREASURER);
    const id = await eventId(page);
    await page.goto(`/app/e/${id}`);
    const t = await tabs(page);
    expect(!t.includes('Settings') && t.includes('Ledger') && t.includes('Withdraw'), `tabs: ${t}`);
    await page.goto(`/app/e/${id}/settings`);
    await page.waitForURL((u) => !u.pathname.endsWith('/settings'));
    await page.goto(`/app/e/${id}/ledger`);
    await page.getByRole('button', { name: 'Record payment' }).waitFor({ timeout: 10_000 }).catch(() => {});
    expect(await page.getByRole('button', { name: 'Record payment' }).count() === 1, 'treasurer cannot record cash');
    expect((await post(page, `/api/events/${id}/settings`, { tipsEnabled: true })) === 403, 'settings API not refused');
  });

  await test('helper: no ledger, no exports, phone numbers hidden', async (page) => {
    await login(page, HELPER);
    const id = await eventId(page);
    await page.goto(`/app/e/${id}`);
    const t = await tabs(page);
    expect(!t.includes('Ledger') && t.some((x) => x.startsWith('To do')) && !t.includes('Withdraw') && !t.includes('Settings'), `tabs: ${t}`);
    expect(await page.locator('a[href*="/export?"]').count() === 0, 'exports visible');
    const r = await page.request.get(`/api/events/${id}/export?format=csv`);
    expect(r.status() === 403, `export status ${r.status()}`);
    expect(!(await page.content()).includes('+256'), 'full phone number visible');
  });

  await test('super admin: overview, team and actions; adds a Support member', async (page) => {
    await login(page, SUPER);
    await page.goto('/admin');
    await page.getByText('Waiting for the team').waitFor();
    expect(await page.getByText('Admin · Super admin').count() >= 1, 'role chip');
    expect((await post(page, '/api/admin/team-set', { phone: SUPPORT, role: 'support' })) === 401, 'no step-up asked');
    await stepUp(page);
    expect((await post(page, '/api/admin/team-set', { phone: SUPPORT, role: 'support' })) === 200, 'team-set failed');
    await page.goto('/admin?tab=events');
    await page.getByRole('button', { name: 'Freeze' }).first().waitFor({ timeout: 10_000 }).catch(() => {});
    expect(await page.getByRole('button', { name: 'Freeze' }).count() > 0, 'no freeze buttons');
  });

  await test('support admin: read-only everywhere', async (page) => {
    await login(page, SUPPORT);
    await page.goto('/admin?tab=events');
    await page.getByText('read-only access').waitFor();
    expect(await page.getByRole('button', { name: 'Freeze' }).count() === 0, 'freeze visible');
    expect((await post(page, '/api/admin/freeze', { eventId: 'x', frozen: true })) === 403, 'freeze not refused');
    expect((await page.request.get('/api/admin/analytics?days=30')).status() === 403, 'export not refused');
  });

  await test('finance admin: money actions only', async (page) => {
    await login(page, FINANCE);
    await page.goto('/admin?tab=payments');
    await page.getByRole('button', { name: 'Refund' }).first().waitFor({ timeout: 10_000 }).catch(() => {});
    expect(await page.getByRole('button', { name: 'Refund' }).count() > 0, 'no refund buttons');
    await page.goto('/admin?tab=events');
    expect(await page.getByRole('button', { name: 'Freeze' }).count() === 0, 'finance can freeze');
    expect((await post(page, '/api/admin/freeze', { eventId: 'x', frozen: true })) === 403, 'freeze not refused');
    expect((await post(page, '/api/admin/team-set', { phone: 'x@example.com', role: 'super' })) === 403, 'team not refused');
    expect((await post(page, '/api/admin/refund', { paymentId: 'x', note: 'x' })) === 401, 'refund without fresh code');
    expect((await page.request.get('/api/admin/analytics?days=30')).status() === 200, 'export refused');
  });

  await test('trust & safety admin: safety actions only', async (page) => {
    await login(page, TRUST);
    await page.goto('/admin?tab=events');
    await page.getByRole('button', { name: 'Freeze' }).first().waitFor({ timeout: 10_000 }).catch(() => {});
    expect(await page.getByRole('button', { name: 'Freeze' }).count() > 0, 'no freeze buttons');
    await page.goto('/admin?tab=payments');
    expect(await page.getByRole('button', { name: 'Refund' }).count() === 0, 'trust can refund');
    expect((await post(page, '/api/admin/refund', { paymentId: 'x', note: 'x' })) === 403, 'refund not refused');
    expect((await post(page, '/api/admin/payout-review', { payoutId: 'x', approve: true, note: '' })) === 403, 'payout review not refused');
    const nav = await page.locator('nav a[href^="/admin?tab="]').allInnerTexts();
    expect(!nav.includes('Revenue'), 'trust sees revenue');
  });

  await test('export: each staff role only sees the data it may take', async (page) => {
    const kinds = async () => page.locator('label:has(input[type=checkbox]) span.font-semibold').allInnerTexts();
    await login(page, FINANCE);
    await page.goto('/admin?tab=export');
    let k = await kinds();
    expect(k.includes('Pledges') && k.includes('Payments') && !k.includes('Accounts') && !k.includes('Audit log'), `finance: ${k}`);
    await login(page, TRUST);
    await page.goto('/admin?tab=export');
    k = await kinds();
    expect(k.includes('Events') && k.includes('Pledgers') && !k.includes('Payments'), `trust: ${k}`);
    expect((await post(page, '/api/admin/export', { datasets: ['payments'], analytics: false, from: null, to: null, type: null, phones: false, format: 'xlsx' })) === 403, 'trust got payments');
    await login(page, SUPPORT);
    await page.goto('/admin');
    const nav = await page.locator('nav a[href^="/admin?tab="]').allInnerTexts();
    expect(!nav.includes('Export'), 'support sees Export');
  });

  await test('accounts: super admin can open and control any account; support cannot', async (page) => {
    await login(page, SUPER);
    await page.goto('/admin?tab=accounts&kind=organizers');
    await page.locator('a[href*="tab=accounts&user="]').first().click();
    await page.getByText('Manage this account').waitFor();
    await login(page, SUPPORT);
    await page.goto('/admin?tab=accounts');
    await page.locator('a[href*="tab=accounts&user="]').first().click();
    await page.getByText('Only super admins can change accounts').waitFor();
    expect((await post(page, '/api/admin/account-suspend', { userId: 'x', reason: 'testing the rule here', freezeEvents: false })) === 403, 'support could suspend');
  });

  await test('homepage shows the partners strip', async (page) => {
    await page.goto('/');
    await page.locator('#partners-title').waitFor();
    expect((await page.locator('.partners-track li').count()) >= 8, 'partners missing');
  });

  await test('organizer: record a meeting pledge, upload a list, remind, post an update', async (page) => {
    await login(page, ORGANIZER);
    const id = await eventId(page);
    await page.goto(`/app/e/${id}`);
    // The first visit compiles the page; click again until the form has opened (the page is interactive).
    await openAddOne(page);
    await page.getByLabel('Your name').fill('Meeting Guest');
    await page.getByLabel('Your phone number').fill('0772 777 001');
    await page.getByLabel('How much?').fill('75000');
    await page.getByRole('button', { name: 'Add pledge', exact: true }).click();
    await page.getByText('was added. The message to confirm').waitFor();
    await page.getByRole('button', { name: 'Upload a list (Excel/CSV)' }).click();
    await page.locator('input[type=file][accept=".xlsx,.csv"]').setInputFiles({ name: 'list.csv', mimeType: 'text/csv', buffer: Buffer.from(['Name,Phone,Amount', 'List One,0772777002,20000', 'List Two,0772777003,30000', ''].join('\n')) });
    await page.getByRole('button', { name: 'Check the file' }).click();
    await page.getByText('2 pledges found').waitFor();
    await page.getByRole('button', { name: 'Add 2 pledges' }).click();
    await page.getByText('2 added.').waitFor();
    await page.reload();
    await page.getByText('Recorded by committee').first().waitFor();
    expect((await page.getByText('Recorded by committee').count()) >= 3, 'recorded chips missing');
    const r = await page.evaluate(async (id) => (await fetch(`/api/events/${id}/remind-owing`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status, id);
    expect(r === 200 || r === 400, `remind status ${r}`); // 400 only if run during quiet hours
    await page.getByPlaceholder('Write your update…').fill('We reached half of our target. Thank you!');
    await page.getByRole('button', { name: 'Post update' }).click();
    await page.getByText(/Posted/).waitFor();
    const slug = await page.locator('a[href^="/e/"][target="_blank"]').first().getAttribute('href');
    await page.goto(slug);
    await page.getByText('We reached half of our target').waitFor();
    const og = await page.locator('meta[property="og:image"]').getAttribute('content');
    expect(!!og && /\/api\/(files|og)/.test(og), 'no link preview image');
  });

  await test('meeting pledge already paid: only the treasurer records the cash; it shows as held by the committee', async (page) => {
    await login(page, ORGANIZER);
    let id = await eventId(page);
    const refused = await page.evaluate(async (id) => (await (await fetch(`/api/events/${id}/record-pledge`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Cash Try', phone: '0734777010', amount: 10000, dueDate: null, paid: 10000, paidVia: 'cash' }) })).json()), id);
    expect(refused.added === 0 && refused.errors?.[0]?.error === 'cash_needs_treasurer', `organizer recorded cash: ${JSON.stringify(refused)}`);
    await login(page, TREASURER);
    id = await eventId(page);
    await page.goto(`/app/e/${id}`);
    await openAddOne(page);
    await page.getByLabel('Your name').fill('Cash Giver');
    await page.getByLabel('Your phone number').fill('0734777011'); // 073 number typed without spaces
    await page.getByLabel('How much?').fill('40000');
    await page.getByLabel('How much?').click();
    expect((await page.getByLabel('Your phone number').inputValue()) === '0734 777 011', 'phone not tidied');
    await page.getByRole('radio', { name: 'Paid part' }).click();
    await page.getByLabel('Amount already paid').fill('15000');
    await page.getByLabel('Paid to the committee by').selectOption('cash');
    await page.getByRole('button', { name: 'Add pledge', exact: true }).click();
    await page.getByText('received by the committee').waitFor();
    await page.reload();
    await page.getByText('Held by the committee').waitFor();
  });

  await test('private pages are never stored on the device; logout clears what was stored', async (page) => {
    const stored = () => page.evaluate(async () => {
      const out = [];
      for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) out.push(new URL(r.url).pathname);
      return out;
    });
    await page.goto('/');
    await page.evaluate(() => navigator.serviceWorker?.ready);
    await page.reload(); // now the offline helper is in control
    await login(page, ORGANIZER);
    await page.goto('/app');
    await page.goto('/admin').catch(() => {});
    await page.goto('/my');
    await page.goto('/help');
    await page.waitForTimeout(800);
    const s = await stored();
    expect(!s.some((p) => /^\/(app|admin|my|p|pay|r)(\/|$)/.test(p)), `private page stored: ${s.join(', ')}`);
    expect(s.includes('/help'), `public page not stored: ${s.join(', ')}`);
    await page.goto('/app');
    await page.getByRole('button', { name: 'Log out' }).first().click();
    await page.waitForURL((u) => u.pathname === '/');
    await page.waitForTimeout(800);
    expect(!(await stored()).includes('/help'), 'logout did not clear stored pages');
  });

  await test('"Contact us" in the title bar leads to the contact form', async (page) => {
    await page.setViewportSize({ width: 1200, height: 800 });
    await page.goto('/');
    const form = page.locator('#contact-form');
    for (let i = 0; i < 10 && !(await form.evaluate((el) => el.classList.contains('contact-flash'))); i++) {
      await page.locator('header').getByRole('link', { name: 'Contact us' }).click();
      await page.waitForTimeout(1200);
    }
    const box = await form.boundingBox();
    expect(!!box && box.y < 800 && box.y + box.height > 0, `form not in view: ${JSON.stringify(box)}`);
    expect(await page.evaluate(() => document.activeElement?.id) === 'hp-name', 'cursor not in Your name');
    await page.goto('/my');
    await page.locator('header').getByRole('link', { name: 'Contact us' }).click();
    await page.waitForURL(/\/help\?topic=pledge#contact/);
    await page.locator('#contact-form.contact-flash').waitFor();
    expect(await page.locator('#hp-topic').inputValue() === 'pledge', 'topic not chosen');
  });

  await test('help: contact Ahadi, support answers, the person sees the answer', async (page) => {
    await page.goto('/help');
    await page.getByText('Do I need an account to pledge?').click();
    await page.getByLabel('Your name').fill('E2E Visitor');
    await page.getByLabel('Phone (WhatsApp) or email').fill('0772 777 009');
    await page.getByLabel('Your message').fill('My mobile money payment did not show on my pledge.');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await page.getByText(/Your reference is AH-SUP-/).waitFor();
    const link = await page.getByRole('link', { name: 'Open my request' }).getAttribute('href');
    await login(page, SUPPORT);
    await page.goto('/admin?tab=support');
    await page.getByText('E2E Visitor').first().click();
    await page.getByLabel('Your answer').fill('Thanks, we found your payment and it now shows.');
    await page.getByRole('button', { name: 'Send answer' }).click();
    await page.getByText('Answer sent.').waitFor();
    await page.goto(link);
    await page.getByText('we found your payment').waitFor();
  });

  await test('signed-out visitors cannot open admin or event dashboards', async (page) => {
    await page.goto('/admin');
    await page.waitForURL(/\/login/, { timeout: 15000 });
    const r = await page.request.get('/api/events/x/export?format=csv');
    expect(r.status() === 403, `export ${r.status()}`);
  });

  await browser.close();
  const failed = results.filter((r) => !r[0]).length;
  console.log(`\n${results.length - failed} passed, ${failed} failed`);
  return failed;
}

/** Open "Add one pledge". The first visit compiles the page, so a click can come before it is interactive. */
async function openAddOne(page) {
  for (let i = 0; i < 10; i++) {
    if (await page.locator('#rp-name').isVisible()) return;
    await page.getByRole('button', { name: 'Add one pledge' }).click();
    try { await page.locator('#rp-name').waitFor({ timeout: 4000 }); return; } catch { /* not interactive yet: try again */ }
  }
}
