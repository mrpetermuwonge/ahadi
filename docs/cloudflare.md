# Ahadi on Cloudflare

Every push to `main` on GitHub builds and deploys the Worker `ahadi`. Settings are in `wrangler.jsonc`.

## One-time setup
1. **Database:** Cloudflare dashboard → Storage & databases → Hyperdrive → create a connection to the Neon database.
   Use Neon's *direct* connection string (pooling off), and **turn query caching off**: cached balances, codes or
   sessions would be wrong. Put the Hyperdrive id in `wrangler.jsonc` (`hyperdrive`, binding `HYPERDRIVE`).
2. **Secrets:** Workers → ahadi → Settings → Variables and secrets, type *Secret*. The app reads them at once; no new
   deployment is needed.

| Secret | What it is |
| --- | --- |
| `APP_SECRET`, `CRON_SECRET` | Each a new random value of 32+ characters. Never change `APP_SECRET` later: every password would stop working and people would need an emailed code to choose a new one |
| `ADMIN_EMAILS` | Email address(es) of the first super admin. They become super admin when they log in with it |
| `ADMIN_ALERT_EMAILS` | Who gets an email when a withdrawal, number check, report or support request waits |
| `RESEND_API_KEY` | Turns real emails on (steps below) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | "Continue with Google" (steps below) |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Bot check (steps below) |

`ADMIN_PHONES` is no longer used: a phone number proves nothing without a paid code service. It can be deleted.

Admin → System → **Setup** shows which of these are working.

## Login codes by email (Resend)
1. Create an account at resend.com. The free plan sends up to 100 emails a day.
2. Domains → Add domain → `ahadipledges.com`. Resend shows a few DNS records.
3. Cloudflare → ahadipledges.com → DNS → Records: add each one exactly as shown, proxy off ("DNS only").
4. Back in Resend press Verify and wait until the domain says Verified.
5. API keys → Create, permission "Sending access". Copy it once into the Cloudflare secret `RESEND_API_KEY`.
6. Emails come from `EMAIL_FROM` in `wrangler.jsonc` (`login@ahadipledges.com`). Log in once to test.

On a bigger plan set `EMAIL_DAILY_LIMIT` in `wrangler.jsonc` to the new daily number.

## Continue with Google
1. console.cloud.google.com → new project "Ahadi" → OAuth consent screen: External, app name Ahadi, your email.
2. Credentials → Create credentials → OAuth client ID → Web application.
3. Authorized redirect URI: `https://ahadipledges.com/api/auth/google/callback`
4. Put the client ID and client secret into the two Cloudflare secrets.

## Bot check (Turnstile)
Cloudflare dashboard → Turnstile → Add widget: name Ahadi, hostname `ahadipledges.com` (covers its subdomains), mode
Managed. Put the site key and secret key into the two Cloudflare secrets **together**.

## Database changes
A Worker does not run migrations. After adding a file to `db/migrations`, run it before pushing:
`DATABASE_URL=<Neon connection string> npm run db:migrate`

## Moving a phone-only account to email
`DATABASE_URL=<Neon connection string> npm run account:set-email -- 0772123456 name@gmail.com`

## Background jobs
Cloudflare runs them (`triggers` in `wrangler.jsonc`, code in `cloudflare/worker.ts`): payments, reminders and alert
emails every 30 minutes, clean-up and reconciliation at 02:00 Kampala. With real payments, change `*/30` to `*/2`; the
database then never sleeps, so use a paid Neon plan.

## App updates
Every deployment has its own build id, so open apps offer "Update now" by themselves. To force an update for a security
or money fix, raise `min` in `versioning/app.json` to the new version. Write the "what is new" line there too.

## The site is public
`ahadipledges.com` has been open to everyone since v1.35. **Every push to `main` changes the live site**, so run all tests
first. `www` and the old test address lead to it.

## Checklist for a public site
- `OTP_SHOW_ON_SCREEN` must be `false` on a public address: when it is on, anyone can log in as anyone. Switch it off only
  after an email code has really arrived.
- Email, Google and Turnstile keys are in place (Admin → System → Setup is all green).
- `PAYMENT_PROVIDERS` never contains `mock`. It is `none` until ZengaPay is connected; pages then say that money goes to the
  treasurer. With a real provider the payment pages and texts come back by themselves.
- Repeat on the live site: many code requests are stopped; a phone number gives no admin access; "Ask for my link" answers
  the same for any number; the person who typed a pledge can not confirm it; a withdrawal to an unchecked number is refused.
