/**
 * `npm run build`: a normal Next.js build, except on Cloudflare's build servers (WORKERS_CI=1), where it makes the
 * Cloudflare Workers version that `npx wrangler deploy` then uploads.
 */
import { spawnSync } from 'node:child_process';

const cmd = process.env.WORKERS_CI === '1' ? 'npx opennextjs-cloudflare build' : 'npx next build';
const r = spawnSync(cmd, { stdio: 'inherit', shell: true });
process.exit(r.status ?? 1);
