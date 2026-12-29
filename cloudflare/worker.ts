/**
 * Cloudflare entry point: serves the Next.js app, and runs the background jobs from Cloudflare's scheduler
 * (the built-in timer in src/instrumentation.ts needs a server that never stops, which Workers does not have).
 */
// @ts-ignore: created by `opennextjs-cloudflare build`
import { default as app } from '../.open-next/worker.js';

const DAILY = '0 23 * * *';

/** The public address. Other names of the site (www, and the old test address) lead here, so links and logins stay in one place. */
const SITE = 'ahadipledges.com';

/**
 * While login codes show on screen, anyone who can open the site can log in as anyone. So in that mode the app only
 * answers on this address, which Cloudflare Access locks to the testers.
 */
const TEST_HOST = 'test.ahadipledges.com';
const refused = (req: Request, env: Record<string, any>) =>
  env.OTP_SHOW_ON_SCREEN === 'true' && new URL(req.url).hostname !== TEST_HOST;

export default {
  async fetch(req: Request, env: Record<string, any>, ctx: any): Promise<Response> {
    if (refused(req, env)) return new Response('Ahadi is in test mode and not open here yet.', { status: 403 });
    const url = new URL(req.url);
    if (env.OTP_SHOW_ON_SCREEN !== 'true' && url.hostname.endsWith(`.${SITE}`)) {
      return Response.redirect(`https://${SITE}${url.pathname}${url.search}`, url.hostname.startsWith('www.') ? 301 : 302);
    }
    return app.fetch(req, env, ctx);
  },
  async scheduled(event: { cron: string }, env: Record<string, any>, ctx: any) {
    if (!env.CRON_SECRET || !env.HYPERDRIVE) {
      console.warn('[cron] skipped: CRON_SECRET or the database is not set up yet');
      return;
    }
    const jobs = event.cron === DAILY ? ['reconcile', 'retention', 'backup'] : ['pending', 'reminders'];
    for (const job of jobs) {
      try {
        const req = new Request(`${env.APP_URL}/api/cron/${job}`, { method: 'POST', headers: { 'x-cron-secret': env.CRON_SECRET } });
        const res: Response = await app.fetch(req, env, ctx);
        const text = await res.text();
        if (!res.ok) console.error(`[cron] ${job} answered ${res.status}: ${text.slice(0, 200)}`);
      } catch (e) {
        console.error(`[cron] ${job} failed: ${(e as Error).message}`);
      }
    }
  },
};
