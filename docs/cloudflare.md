# Ahadi on Cloudflare

Every push to `main` on GitHub builds and deploys the Worker `ahadi`. Settings are in `wrangler.jsonc`.

## One-time setup
1. **Database:** Cloudflare dashboard → Storage & databases → Hyperdrive → create a connection to the Neon database.
   Use Neon's *direct* connection string (pooling off), and **turn query caching off**: cached balances, codes or
   sessions would be wrong. Put the Hyperdrive id in `wrangler.jsonc` (`hyperdrive`, binding `HYPERDRIVE`).
2. **Secrets:** Workers → ahadi → Settings → Variables and secrets, type *Secret*:
   `APP_SECRET` and `CRON_SECRET`, each a new random value of 32+ characters.
3. **Address:** add the domain only when ready to go public.

## Database changes
A Worker does not run migrations. After adding a file to `db/migrations`, run it before pushing:
`DATABASE_URL=<Neon connection string> npm run db:migrate`

## Background jobs
Cloudflare runs them (`triggers` in `wrangler.jsonc`, code in `cloudflare/worker.ts`): payments and reminders every
30 minutes, clean-up and reconciliation at 02:00 Kampala. With real payments, change `*/30` to `*/2`; the database then
never sleeps, so use a paid Neon plan.

## Before real users
`OTP_SHOW_ON_SCREEN` must stay `false` on a public address: when it is on, anyone can log in as anyone.
