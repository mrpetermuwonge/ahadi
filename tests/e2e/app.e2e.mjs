/** The installable app: manifest, install sheet, and update notices. Same server and browser as the role tests. */
import { chromium } from 'playwright-core';

const ANDROID = 'Mozilla/5.0 (Linux; Android 13; SM-A145F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

export async function runAppTests(BASE) {
  const browser = await chromium.launch({ channel: process.env.E2E_BROWSER === 'chrome' ? 'chrome' : 'msedge', headless: !process.env.E2E_HEADED });
  const results = [];
  const expect = (c, m) => { if (!c) throw new Error(m); };
  const test = async (name, fn, opts = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, baseURL: BASE, hasTouch: true, isMobile: true, extraHTTPHeaders: { 'x-forwarded-for': `10.8.${results.length}.1` }, ...opts });
    const page = await ctx.newPage();
    try { await fn(page, ctx); results.push(true); console.log(`  ✓ ${name}`); }
    catch (e) { results.push(false); console.log(`  ✗ ${name}\n      ${String(e.message).split('\n').filter((l) => l.trim()).slice(0, 3).join('\n      ')}`); await page.screenshot({ path: `/tmp/app-fail-${results.length}.png` }).catch(() => {}); }
    finally { await ctx.close(); }
  };
  /** Pretend a newer deployment is live. */
  const deploy = (ctx, over = {}) => ctx.route('**/api/version', async (r) => {
    const now = await (await r.fetch()).json();
    await r.fulfill({ json: { ...now, build: 'newer', version: '9.9', ...over } });
  });
  const offerInstall = (page) => page.evaluate(() => {
    const e = new Event('beforeinstallprompt');
    e.prompt = async () => { window.__prompted = true; };
    e.userChoice = Promise.resolve({ outcome: 'dismissed' });
    dispatchEvent(e);
  });

  console.log('\nBrowser tests (installed app and updates):');

  await test('manifest: PNG icons, screenshots and id exist; loaded with credentials; version is never cached', async (page) => {
    await page.goto('/');
    const link = page.locator('link[rel="manifest"]');
    expect(await link.count() === 1 && await link.getAttribute('crossorigin') === 'use-credentials', 'manifest link');
    const m = await (await page.request.get('/manifest.webmanifest')).json();
    expect(m.id === '/' && m.icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable'), 'manifest content');
    for (const f of [...m.icons, ...m.screenshots]) {
      const r = await page.request.get(f.src);
      expect(r.ok(), `${f.src}: ${r.status()}`);
      if (f.type === 'image/png') { const b = await r.body(); expect(`${b.readUInt32BE(16)}x${b.readUInt32BE(20)}` === f.sizes, `${f.src} is not ${f.sizes}`); }
    }
    const v = await page.request.get('/api/version');
    expect(v.headers()['cache-control'] === 'no-store', 'version may be cached');
    expect((await v.json()).build, 'no build id');
  });

  await test('Android: one tap opens the phone\'s own install question; "Not now" keeps it away', async (page) => {
    await page.goto('/');
    await offerInstall(page);
    await page.getByRole('button', { name: 'Install', exact: true }).click({ timeout: 8000 });
    expect(await page.evaluate(() => window.__prompted === true), 'install prompt not opened');
    await page.goto('/my');
    await page.goto('/'); // the homepage clears drafts, but not the "Not now"
    await offerInstall(page);
    await page.waitForTimeout(6500);
    expect(!(await page.getByText('Get the Ahadi app').count()), 'asked again after Not now');
  }, { userAgent: ANDROID });

  await test('iPhone: shows the two steps with pictures', async (page) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Install', exact: true }).click({ timeout: 10000 });
    await page.getByText('Add to Home Screen').waitFor();
    expect(await page.locator('[role=dialog] ol svg').count() === 2, 'pictures missing');
  }, { userAgent: IPHONE });

  await test('no install sheet while logging in, pledging or paying', async (page) => {
    await page.goto('/');
    const ev = await page.locator('a[href^="/e/"]').first().getAttribute('href');
    for (const p of ['/login', ev]) {
      await page.goto(p);
      await offerInstall(page);
      await page.waitForTimeout(6000);
      expect(!(await page.getByText('Get the Ahadi app').count()), `sheet on ${p}`);
    }
  }, { userAgent: ANDROID });

  await test('start page suits everyone', async (page) => {
    await page.goto('/start?source=app');
    await page.getByRole('link', { name: 'My pledges' }).waitFor();
    await page.getByRole('link', { name: 'Log in to my events' }).waitFor();
    await page.goto('/download');
    await page.getByText('no separate Android file yet').waitFor();
    expect((await (await page.request.get('/.well-known/assetlinks.json')).json()).length === 0, 'assetlinks should be empty without a key');
  });

  await test('update bar appears, "Later" hides it, "Update now" reloads once', async (page, ctx) => {
    await deploy(ctx);
    await page.goto('/help');
    await page.getByText('A new version of Ahadi is ready').waitFor({ timeout: 12000 });
    await page.getByRole('button', { name: 'Later' }).click();
    await page.waitForTimeout(2500);
    expect(!(await page.getByText('A new version of Ahadi is ready').count()), 'still there after Later');
    await page.evaluate(() => sessionStorage.removeItem('ahadi-later'));
    await page.reload();
    let loads = 0;
    page.on('load', () => { loads++; });
    await page.getByRole('button', { name: 'Update now' }).click({ timeout: 12000 });
    await page.waitForTimeout(7000);
    expect(loads === 1, `reloaded ${loads} times`);
  });

  await test('required update blocks the app, but never someone who is pledging or on the login page', async (page, ctx) => {
    await deploy(ctx, { min: '9.9' });
    await page.goto('/');
    const ev = await page.locator('a[href^="/e/"]').first().getAttribute('href');
    await page.goto(ev);
    await page.locator('button.btn-accent').last().click(); // open the pledge form at once
    await page.waitForTimeout(7000);
    expect(!(await page.getByText('Please update Ahadi').count()), 'interrupted a pledge');
    await page.getByRole('button', { name: 'Close' }).click();
    await page.getByText('Please update Ahadi').waitFor({ timeout: 8000 });
    expect(!(await page.getByRole('button', { name: 'Later' }).count()), 'required update can be skipped');
  });

  await test('files missing after a deployment: reload once, no loop', async (page) => {
    await page.goto('/help');
    let loads = 0;
    page.on('load', () => { loads++; });
    const boom = () => page.evaluate(() => { setTimeout(() => { const e = new Error('Failed to load chunk /_next/static/chunks/old.js'); e.name = 'ChunkLoadError'; throw e; }, 0); }).catch(() => {});
    await page.waitForTimeout(1000);
    await boom();
    await page.waitForTimeout(2500);
    expect(loads === 1, `first time reloaded ${loads} times`);
    await boom();
    await page.waitForTimeout(2500);
    expect(loads === 1, 'reload loop');
  });

  await browser.close();
  const failed = results.filter((r) => !r).length;
  console.log(`\n${results.length - failed} passed, ${failed} failed`);
  return failed;
}
