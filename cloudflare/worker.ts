/**
 * Cloudflare entry point: serves the Next.js app, and runs the background jobs from Cloudflare's scheduler
 * (the built-in timer in src/instrumentation.ts needs a server that never stops, which Workers does not have).
 */
// @ts-ignore: created by `opennextjs-cloudflare build`
import { default as app } from '../.open-next/worker.js';

const DAILY = '0 23 * * *';

export default {
  fetch: app.fetch,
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
