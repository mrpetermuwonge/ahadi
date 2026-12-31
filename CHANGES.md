# Ahadi v1.41 – Changes

*31 Dec 2026 · Clearer words when logging in*

## Latest changes in this version (v1.41)

- The log-in and sign-up pages now say "This is a shared phone or computer", in all three languages.

---

## Earlier versions (for reference)

Each section below happened in an earlier version, shown newest first.

<!-- Changes made in v1.40 (31 Dec 2026) -->
### v1.40 · 31 Dec 2026 · Clear sign-up and log-in, and Back that goes back

> Happened in **v1.40**, not in this version.

- Log in and Create account are now two separate pages. Creating an account asks for a name, email and password, then a code by email proves the address.
- The log-in page has "Forgot password?" and a Show button for the password.
- While someone is logged in, every page shows a round button with their initials: their pages and Log out. It stays until they log out, also on the homepage and on event pages. People who only pledged see a heart that opens their pledges on this phone.
- "This is a shared phone" now logs out when the browser is closed, no longer when opening the homepage.
- Back goes to the page that was really shown before. In the dashboard it goes one level up. It never leads into the log-in form.
<!-- End of v1.40 -->

<!-- Changes made in v1.39 (31 Dec 2026) -->
### v1.39 · 31 Dec 2026 · Share your event on every platform

> Happened in **v1.39**, not in this version.

- The Share page of an event now offers WhatsApp, Facebook, X, Telegram, LinkedIn, Reddit and email (plus Messenger, SMS and Quick share on phones), not only WhatsApp. The pledge card is unchanged.
<!-- End of v1.39 -->

<!-- Changes made in v1.38 (31 Dec 2026) -->
### v1.38 · 31 Dec 2026 · A real dashboard for organizers

> Happened in **v1.38**, not in this version.

- My events now opens with a greeting and four figures for all your events together: events, pledges (and how many in the last 7 days), money pledged (and how much waits to be confirmed), and money collected.
- Quick actions: what is waiting for you, a new event, the pledge card and QR code, and inviting your committee.
- The latest six pledges from all your events, without phone numbers.
- A Share button on every open event in the list.
- On computers, a menu down the side. Phones keep the menu at the bottom.
<!-- End of v1.38 -->

<!-- Changes made in v1.37 (31 Dec 2026) -->
### v1.37 · 31 Dec 2026 · Share any event from the homepage, and faster pages

> Happened in **v1.37**, not in this version.

- Every event card on the homepage, and every event page, has a Share button. It opens a window with WhatsApp, Facebook, X, Telegram, Messenger, LinkedIn, Reddit, email, SMS, a QR code, the link and a ready message. On phones, Quick share opens the phone's own share menu.
- The app now runs next to its database in Frankfurt, so each question to the database is answered much sooner.
- My events, the homepage and the event pages ask the database a few questions instead of one set per event. The money figures are worked out the same way as before.
- A thin line at the top shows at once that a tapped link is loading.
<!-- End of v1.37 -->

<!-- Changes made in v1.36 (30 Dec 2026) -->
### v1.36 · 30 Dec 2026 · Email and password login, and a slideshow that keeps sliding

> Happened in **v1.36**, not in this version.

- Organizers, committee members and Ahadi staff log in with email and password. The first time they get a code by email and then choose a password.
- A code is still asked on a new phone or computer, on a shared phone, and after 3 days without use. The number of days can be changed in Admin → Settings (1 to 30).
- "Email me a code" also replaces a forgotten password. A password is created or changed in My account; that needs a fresh code, logs out other devices and sends the owner an email.
- Passwords are stored only in a scrambled form that cannot be read back. After 10 tries in 15 minutes the password is refused for a while; the code by email still works.
- The homepage slideshow keeps going round without stopping at the end, on phones and computers, and goes on after a touch. Events still need approval in Admin → Events.
<!-- End of v1.36 -->

<!-- Changes made in v1.35 (29 Dec 2026) -->
### v1.35 · 29 Dec 2026 · Ahadi is public at ahadipledges.com

> Happened in **v1.35**, not in this version.

- The site is open to everyone at ahadipledges.com. www and the old test address lead there.
- Login codes go by email only and are no longer shown on screen, so all code limits are active.
- Test payments are off. Closed a gap: the test gateway could have marked a pledge as paid on a public site.
- Until ZengaPay is connected no page offers online payment: people choose the date they will give, the treasurer records the money, and the homepage, help answers, terms and privacy notice say so.
- New contact details: ahadipledges@gmail.com and ahadipledges.com. Answers to Ahadi's emails go to that mailbox.
- Ahadi staff get an email when an event asks to be shown on the homepage. Search engines are told to leave private pages alone.
<!-- End of v1.35 -->

<!-- Changes made in v1.34 (29 Dec 2026) -->
### v1.34 · 29 Dec 2026 · Install the app and get updates

> Happened in **v1.34**, not in this version.

- Ahadi can be installed on the home screen: one tap on Android, two pictures to follow on iPhones. "Not now" hides the question for 14 days, and it never appears while someone logs in, pledges or pays. "Install app" stays in the footer.
- Proper app icons and pictures, and a start page that suits everyone: my events when logged in, otherwise My pledges and Log in.
- "A new version of Ahadi is ready" with Update now and Later. An update for security or money can be made required (versioning/app.json), but never interrupts someone who is pledging, paying or typing.
- After a deployment, a page that asks for old files reloads itself once.
- Ready for the Android app file (APK): download page, link file for Android and steps in docs/android.md. The file itself still has to be built and signed by the owner.
<!-- End of v1.34 -->

<!-- Changes made in v1.33 (29 Dec 2026) -->
### v1.33 · 29 Dec 2026 · Email login, pledging without a login, and a to-do list for messages

> Happened in **v1.33**, not in this version.

- Organizers, committee members and Ahadi staff log in with a 6-digit code by email, or with Google. No passwords. Phone login and phone codes are switched off (PHONE_MESSAGES=manual) and come back with PHONE_MESSAGES=automatic once WhatsApp or SMS is connected.
- Codes last 10 minutes, any recent code works, and coming back from the email app returns to the code step. Codes are limited per email address, per internet connection and per day, counted in the database. Cloudflare Turnstile (bot check) is ready for its keys.
- "This is a shared phone" logs the person out at the homepage or when the browser closes. The first super admin comes from ADMIN_EMAILS; ADMIN_PHONES is ignored.
- Staff are added by email. Super admins can change an account's email after checking the person: logins end, the old address is told and withdrawals pause for 72 hours. Command: npm run account:set-email -- <phone> <email>.
- Committee invites are private links that work once for 7 days. The person logs in with their own email and has no access until the organizer approves.
- Pledging takes three short screens with no account, code or password. The pledge is saved on the phone (My pledges, 90 days) and the private link can be sent to the person's own WhatsApp. "Ask for my link" always gives the same answer.
- New pledges wait until their number is confirmed: by the link the organizer sends to it, by "I know this person", or by a real payment from that number. Organizers see Confirmed and Waiting totals; the public page shows confirmed pledges and money received. Older pledges keep counting.
- To-do list: welcome, link, reminder and thank-you messages are ready-made and sent from the organizer's own WhatsApp with one tap. Nothing is marked as sent until someone says so. One task per reason, one message per person, reserved for 10 minutes while someone sends it, and checked again before opening.
- Fixed: with no message service connected, reminders and notices were recorded as sent although nothing went out.
- Withdrawal numbers must be checked by Ahadi staff before use, and a changed number waits 24 hours. Numbers trusted under the old rule must be checked again.
- Email alerts to Ahadi staff (withdrawals, numbers to check, reports, support, email limit) and one optional morning email to organizers. Codes and private links never appear in logs, alerts or the audit log.
- Updated privacy notice: organizers can see a pledger's number and message them from their own WhatsApp.
<!-- End of v1.33 -->

<!-- Changes made in v1.32 (28 Dec 2026) -->
### v1.32 · 28 Dec 2026 · Ahadi runs on Cloudflare with a hosted database

> Happened in **v1.32**, not in this version.

- Upgraded to Next.js 16, React 19 and Zod 4, and fixed everything the upgrade broke (installing, type checks, pages and links that read their address, spreadsheet export and upload).
- Ahadi now runs on Cloudflare Workers. Every push to main on GitHub is built and deployed automatically.
- Hosted PostgreSQL database at Neon (Frankfurt), connected through Cloudflare Hyperdrive with query caching off, so balances and logins are never stale. No demo data in it.
- Background jobs run from Cloudflare's scheduler: payments and reminders every 30 minutes, reconciliation and clean-up at 02:00 Kampala.
- Private test site test.ahadipledges.com, locked by Cloudflare Access to invited emails. Login codes show on screen there only; every other address is refused while that is on.
- Secrets: .env.local is no longer in the GitHub repository. APP_SECRET, CRON_SECRET and the admin phone are kept as secrets in Cloudflare.
- New "Get latest Ahadi.bat": one double-click brings the newest version from GitHub into Ahadi Latest and saves its numbered folder. Files you edited yourself are kept aside first.
- 93 unit tests and 20 browser tests pass, the browser tests on the Cloudflare version. Setup notes: docs/cloudflare.md.
<!-- End of v1.32 -->

<!-- Changes made in v1.31 (19 Nov 2026) -->
### v1.31 · 19 Nov 2026 · Data flow review: 14 fixes to money, privacy and database rules

> Happened in **v1.31**, not in this version.

- "This is not my pledge" now leaves every flow: no payment or amount change on it (that could have made the books show a negative pledge), not counted as a supporter or towards the free-plan limit, not on the public supporters list, not shown as "Paid" in My pledges, and the committee list marks it without counting it as paid. If the person later pledges themselves, the same record reopens with the new amount.
- Admin analytics and the Admin pledge export now take amounts from the books and leave rejected pledges out (a rejected pledge used to show as fully paid). The staff pledger lookup marks rejected pledges. Event exports leave them out.
- Withdrawals: a timeout or network error no longer marks a withdrawal as failed (the money may already have been sent, and releasing it could let it be withdrawn twice). It stays "processing" and the background job asks the provider what happened. A withdrawal is only ever started once.
- Refunds: the money is reserved in the books first (new account refund_pending, with the event locked like a withdrawal), so a refund and a withdrawal can never take the same money. A failed refund releases the reservation. A late or repeated "payment succeeded" during a refund no longer changes the payment or its receipt number.
- Payment provider messages: if applying one fails, it is no longer marked as seen, so the provider's retry is processed.
- Privacy: the offline helper now stores only public pages (home, event pages, Help, login, legal). Organizer and admin dashboards, personal pledge links, My pledges, payments, receipts and Support conversations are never stored on the device, older stored copies are deleted, and logging out clears what was stored and the form drafts.
- Privacy: "Delete my data" now also removes the person's name, number and messages from Support requests. Private ID documents can be opened only by their owner, Super admins and Trust & safety (not Support or Finance).
- Database rules (migration 014): allowed values for statuses, roles, sources, payment methods, ledger kinds and accounts; no negative fees or tips; and the database itself checks that every ledger journal balances when it is saved. Existing data is left exactly as it was (the rules apply to new and changed rows). Plus 13 indexes for lookups that grow with real use.
- Daily check now also flags refunds stuck for over an hour, withdrawals stuck for over a day, negative balances, and stored pledge amounts that differ from the books.
- Message allowance: "Remind everyone" and update messages now count towards the event's free messages and use message credits like reminders; the committee is told how many were not sent.
- A person recorded by the committee gives their own consent when they confirm the pledge.
- Adding a phone that was invited as Ahadi staff keeps the staff role, and moves any Support work assigned to it (it used to drop the role or fail).
- Before the database update the live database was copied to .data/pglite-before-v1.31. 10 new unit tests (93 in total) and 1 new browser test (20 in total), all passing on a production build.
<!-- End of v1.31 -->

<!-- Changes made in v1.30 (18 Nov 2026) -->
### v1.30 · 18 Nov 2026 · Clear Log in button, and saved messages no longer vanish

> Happened in **v1.30**, not in this version.

- Homepage title bar: the account button is always visible and clear. Signed out it is a green "Log in" button; signed in it shows "My events" with a person icon (the login button was never removed: it changes to "My events" once you are signed in). On small phones it no longer squeezes onto two lines or presses against the logo; the language picker hides its globe on phones to make room.
- Every page title bar was checked at 6 screen widths (320 to 1280px), signed in and signed out: nothing overlaps, nothing wraps, nothing spills off the screen.
- Important fix found while testing: in the real (production) app, after saving something (a meeting pledge, a list upload, a Support answer, settings…) the whole page was rebuilt, so the form closed and the "Done" message disappeared before people could read it. Cause: a page-wide loading placeholder at the top level. It was removed (the pages keep their own loading placeholders, and Admin got its own), and every refresh after a save now updates the page in the background.
- Browser tests now run on a production build, exactly like real users get (they used to run in development mode, which hid the problem above), and each test acts as a separate visitor. 19 browser checks and 83 unit tests pass, twice in a row.
<!-- End of v1.30 -->

<!-- Changes made in v1.29 (18 Nov 2026) -->
### v1.29 · 18 Nov 2026 · "Contact us" in the title bar

> Happened in **v1.29**, not in this version.

- A "Contact us" button (chat icon with a green dot) is now in the title bar of the homepage, Help, every event page, login, My pledges, personal pledge pages and the organizer area. On phones it shows as the icon only, so the bar does not get crowded.
- On the homepage and Help page it glides down to the contact form, makes the form glow briefly and (on a computer) puts the cursor in "Your name". On other pages it opens Help → contact form, which glows the same way.
- The right topic is chosen for you: "My pledge" from event, pledge and My pledges pages, "Account" from login, "An event I run" from the organizer area.
- People who turn off motion on their device get a steady outline instead of the glow. 1 new browser test (19 in total, all passing).
<!-- End of v1.29 -->

<!-- Changes made in v1.28 (18 Nov 2026) -->
### v1.28 · 18 Nov 2026 · Partners strip fits the page

> Happened in **v1.28**, not in this version.

- Homepage "Our partners" strip is now the same width as the rest of the page (it no longer runs from edge to edge of the screen) and fades out softly at both ends.
- Partner logos are a little bigger (56px instead of 48px), with slightly taller cards.
<!-- End of v1.28 -->

<!-- Changes made in v1.27 (18 Nov 2026) -->
### v1.27 · 18 Nov 2026 · Phone numbers fix themselves, meeting pledges already paid, Contact Ahadi on the homepage

> Happened in **v1.27**, not in this version.

- Phone numbers: every Ugandan 07xx number is now accepted (073x and other new ranges were refused before). Numbers tidy themselves when you leave the box: 0734545678, +256734545678, 256 734-545-678 and +256 0734… all become 0734 545 678. Works on every phone box (pledging, login, committee, meeting pledges, admin).
- Meeting pledges can now be recorded as "Not yet", "Paid in full" or "Paid part", with how it was paid (cash, mobile money to a committee member, bank). Excel/CSV lists can have an optional Paid column.
- How it reaches the books: money given to the committee is recorded as collected but "held by the committee" (not money in Ahadi). It counts towards the total and the progress, can never be withdrawn through Ahadi, and has no Ahadi fee; Ahadi's own revenue and cash are untouched. Money paid later through Ahadi follows the normal path (Ahadi fee, withdrawable). Fully paid meeting pledges get no reminders.
- Separation of duties: only the treasurer (or the organizer when there is no treasurer) can say money was already received. The organizer of an event with a treasurer sees a note instead, and the server refuses it too.
- Independent check: the person gets a WhatsApp/SMS saying what was recorded as already given and is asked to confirm. Their pledge page lists that money as "Given to the committee · Not through Ahadi". If they say "This is not my pledge", the pledge and the cash recorded on it are undone and Ahadi Trust & safety gets a flag to check where the money is. "Not my pledge" is now only blocked once the person paid through Ahadi themselves.
- Organizer dashboard: new "Where the money is" card: paid through Ahadi (ready to withdraw / sent), held by the committee, still owed.
- Contact Ahadi on the homepage: a new section with call, email and website tiles, quick topics and the contact form. Help page shows the same contact tiles next to the form; the footer shows the contact details and a "Contact us" link; the privacy notice names the contact email and phone.
- Ahadi contact details: www.ahadi.tech, 0200 919 289, ahadi@gmail.com (kept in one place: src/lib/contact.ts).
- 1 new WhatsApp template (recorded_paid; 23 in total, see docs/whatsapp-templates.md). Small fix: totals never show "-0". 6 new unit tests (83 in total); browser tests now 18, all passing.
<!-- End of v1.27 -->

<!-- Changes made in v1.26 (18 Nov 2026) -->
### v1.26 · 18 Nov 2026 · Meeting pledges, link previews, remind everyone, updates to supporters, Help and Support

> Happened in **v1.26**, not in this version.

- Pledges made at a meeting: organizers and treasurers can add a pledge for someone, or upload an Excel/CSV list (Name, Phone, Amount, optional Due date; sample file included; checked before anything is saved; up to 500 rows). Each person gets a WhatsApp/SMS with their own link to confirm, pay, or say "This is not my pledge" (then it is removed from the totals and reminders stop; not possible once something was paid). Recorded pledges are marked on the dashboard (waiting / confirmed / not my pledge).
- Link previews: sharing an event on WhatsApp, Facebook or SMS now shows the event's picture, name and a short line. Events without a picture get a branded preview image with their name. (Previews work once APP_URL is the real public address.)
- "Remind everyone who still owes": one button sends a WhatsApp/SMS reminder to every pledger with a balance, with a count and total first. At most once a day per event, never at night (quiet hours).
- Updates to supporters: the organizer posts news (text and an optional photo) that shows on the event page under "Updates from the organizer", and can also message every pledger (at most once a day, never at night). The organizer can remove an update; Ahadi staff (Super admin, Trust & safety) can hide an inappropriate one.
- Help page (/help): 14 answers to common questions in four groups, and "Contact Ahadi" with a topic (payment problem, my pledge, my event, account, fraud, other). The person gets a reference number and a private link to follow the conversation; linked from the footer, My pledges and the personal pledge page.
- Admin → Support inbox (all staff; Support may answer): fraud and payment problems first, filters (waiting, answered, resolved, assigned to me), assign to me, answer (the person is told on WhatsApp or email), resolve or reopen, and a link to look up the person's pledges and messages. Waiting requests are counted in the menu.
- 4 new WhatsApp templates (recorded, nudge, update, support_reply; 19 in total, see docs/whatsapp-templates.md), editable SMS wording for each.
- Database change: migration 013. 5 new unit tests (78 in total); browser tests now 17, all passing.
<!-- End of v1.26 -->

<!-- Changes made in v1.25 (18 Nov 2026) -->
### v1.25 · 18 Nov 2026 · Demo logos and event pictures, admin portal reorganised and completed

> Happened in **v1.25**, not in this version.

- Demo logos for the 8 demo partners (simple illustrated badges, one per partner) and demo pictures on 7 of the 8 events (illustrations matched to the event: rings for the wedding, a candle for the funeral, a heart line for hospital appeals, a church at sunset, a water drop for the boreholes, a graduation cap). Peter's graduation keeps its real photo. Partner logos in the homepage strip are now larger (48 px).
- Admin portal reorganised: a grouped sidebar on computers (Home; People; Events & trust; Money; Data & system) and one scrolling row on phones, with counts of waiting work (reports, documents, withdrawals to review, reconciliation, settings to approve, homepage requests). Each page has a clear title; on phones the staff role badge moves under the title so the top bar fits.
- Settings now use plain-language names in groups (Fees & prices, Free plan, Tips & rewards, Safety limits, Messages & reminders, Homepage), with the technical name shown small underneath.
- New: change or remove an event's cover picture (Super admin, Trust & safety), e.g. an inappropriate photo; each event in Admin → Events shows a small thumbnail. Change or remove a partner's logo.
- New: SMS wording editor (Admin → Settings, super admins): change the text of every reminder, receipt and committee message per event type and language, with checks for allowed placeholders and the link; reset to the built-in text any time.
- New support tools: find a pledger by phone (their pledges, balances and the messages sent to them) in Admin → Accounts, and a recent-messages log with a "failed only" filter in Admin → System.
- Checked as every staff role (Super admin, Finance, Trust & safety, Support): every tab, every account page, every event's admin view and all searches load with no errors, no browser errors and nothing wider than the screen.
- Fixed: the Accounts table said "Your name" instead of "Name"; "Log out" no longer wraps on phones. 3 new unit tests (73 in total).
<!-- End of v1.25 -->

<!-- Changes made in v1.24 (18 Nov 2026) -->
### v1.24 · 18 Nov 2026 · Choose-what-you-need data export, super admin control of all accounts, partners strip

> Happened in **v1.24**, not in this version.

- Removed "New event" from the organizer menu (top bar and phone bottom bar). The "+ New event" button on My events stays.
- Admin → Export: staff tick the kinds of data they need (events, pledges, payments, withdrawals, refunds, Ahadi revenue, accounts, pledgers, messages, reports, audit log, analytics summary), choose a date range, an event type, Excel (one sheet per kind, plus an "About this export" sheet) or CSV (one kind). Each kind is limited to the staff roles allowed to see it; phone numbers are hidden unless a Super admin or Finance asks for them; files with personal data need a fresh code; every export is recorded in the audit log.
- Admin → Accounts: every account on Ahadi (organizers, committee members, staff), with search and filters (organizers, committee, staff, suspended). Each account page shows its events and roles, withdrawal destinations, logins and recent actions. Super admins can rename, sign out on all devices, suspend (optionally freezing their events) and reactivate, with a reason and a fresh code. A suspended account is logged out at once and cannot log in any way. Never your own account; never the last active super admin. Other staff see accounts read-only.
- Homepage: a small sliding "Our partners" strip (pauses on hover; still and swipeable for people who prefer less motion). Eight demo partners with made-up names are included.
- Admin → Partners (Super admin, Trust & safety): add partners with a short line, https website and logo; show/hide, reorder, delete. Demo partners are marked so they can be replaced before launch.
- Database change: migration 012 (account suspension, partners). 4 new unit tests (70 in total); browser tests now 15 (export per role, accounts, partners strip).
<!-- End of v1.24 -->

<!-- Changes made in v1.23 (17 Nov 2026) -->
### v1.23 · 17 Nov 2026 · Demo staff accounts for every admin role, and conflict-of-interest rules

> Happened in **v1.23**, not in this version.

- Demo Ahadi staff, one per admin role: 0700 000 001 Ahadi Admin and 0700 000 002 Grace Namuli (Super admins), 0700 000 003 Daniel Okello (Finance), 0700 000 004 Joan Akello (Trust & safety), 0700 000 005 Brian Ssali (Support). Added to the running app and to the demo seed.
- With two super admins, the two-person rule for money settings (fees, prices, limits) can now be tested: one proposes, the other approves.
- Each role was checked as that person: tabs, buttons on every tab, and every admin action against the server. Super: 13 tabs, all 16 actions. Finance: refunds, withdrawal reviews, reconciliation, payment jobs, analytics export. Trust & safety: freeze, verify, homepage, reports, documents, erasure (no Revenue tab). Support: read-only, every action refused.
- New rule (conflict of interest): Ahadi staff cannot review a withdrawal, refund a payment or take over an event where they are themselves on the committee or asked for it. Another staff member must do it.
- Browser tests now also cover the Finance and Trust & safety admins (12 checks, all pass). 1 new unit test (66 in total).
<!-- End of v1.23 -->

<!-- Changes made in v1.22 (17 Nov 2026) -->
### v1.22 · 17 Nov 2026 · Production readiness: security, privacy, backups, alerts, refunds and browser tests

> Happened in **v1.22**, not in this version.

- Security headers on every page: Content Security Policy (only Ahadi's own scripts, images and connections; never inside another site's frame), Cross-Origin-Opener-Policy, and HSTS in production.
- Speed limits per IP address on every action (stricter for login and code requests), answering "Too many attempts, wait a minute" instead of letting floods through.
- The two portal switches ("My pledges" from the organizer menu and "Open my events dashboard") are now button presses (POST) checked to come from Ahadi's own pages; old links just open the right page without changing anything.
- Data protection: each pledge and each new account records the version of the privacy notice that was accepted. A daily clean-up removes old one-time codes, portal visits and expired sessions, blanks message wording after 365 days and provider notifications after 180 days. Money records, receipts and the audit log are kept.
- Right to erasure: erasing a pledger now also removes their phone number from the message log, codes and portal visits. Trust & safety and Super admins can erase a person's data on request (Admin → Privacy, with a fresh code).
- Backups: the embedded database is backed up every night at 02:00 while the app runs (newest 14 kept in .data/backups); super admins can back up on demand. New restore script: npm run db:restore -- <file> (tested).
- Health check for uptime monitors: /api/health (database, schema version, last backup). Error alerts: every unexpected error is logged as JSON and, with ALERT_WEBHOOK_URL set, sent to Slack/Teams/Discord/Google Chat (at most once per 10 minutes per error). Failing background jobs also alert.
- Refunds: new Admin → Payments tab to search payments by receipt, phone, ID or event. Finance and Super admins can refund with a reason and a fresh code. A refund can never happen twice, is refused if the event already withdrew the money, and is undone in the ledger (pledge owed again, fees/tips reversed, Event Pass removed, credits taken back).
- New admin tabs: Payments, Privacy (consent versions, retention rules, erasures) and System (health, database, backups, alerts, recent runs). New admin permissions: payments.view/refund, privacy.erase, ops.view/run.
- Fixed: a brand-new number verifying on the pledge form was greeted "Welcome back, 0772…" (its own number as a name). Now only real returning pledgers are welcomed back, and only by a real name. Found by the new browser tests.
- Browser tests for every role (npm run test:e2e): pledging and paying, My pledges, organizer, treasurer, helper, super admin, support admin, signed-out visitors and the security headers, in a real Edge browser against a separate copy of the app with its own demo database (10 checks, all pass).
- Database change: migration 011 (consent and terms versions, ops runs). 6 new unit tests (65 in total). TODO.md has new sections for operations and data protection.
<!-- End of v1.22 -->

<!-- Changes made in v1.21 (17 Nov 2026) -->
### v1.21 · 17 Nov 2026 · Fresh code for money actions, admin roles, admin analytics, committee alerts, handover and recovery

> Happened in **v1.21**, not in this version.

- "Confirm it's you": withdrawals (request and second approval), adding or removing committee members, handing an event over, adding a payout phone number and sensitive admin actions now need a fresh one-time code, even when logged in. One code covers 10 minutes. The action continues by itself after the code.
- Admin roles: Super admin (everything), Finance (withdrawal reviews, reconciliation, revenue, analytics export, payment jobs), Trust & safety (reports, freezing, document checks, verified badge, homepage approvals) and Support (read-only). Every tab, button and admin action follows one table (src/lib/adminPermissions.ts), and the server checks again.
- New Team tab: super admins add staff by phone, change their role or remove them. Nobody changes their own role, there is always at least one super admin, and a role change logs the person out.
- Two-person rule for money settings (fees, prices, limits, tips): a second super admin must approve the change; the proposer cannot approve it.
- Admin sessions last 8 hours (organizers stay 30 days). Admin pages show the staff role next to "Admin".
- New Overview tab (admin analytics) for 7/30/90/365 days: work waiting for the team, money (pledged, collected, collection rate, outstanding, held for organizers, paid out, pending withdrawals, Ahadi revenue), a daily pledged-vs-collected chart, activity (events, pledges, fully paid rate, payment success, organizers, pledgers, trust, staff), event types, payment methods and failure reasons, top events, messages sent and events by organizer type. CSV export for Finance and Super admins. All figures come from the ledger.
- Events tab: search by name, link or phone; open any event's dashboard read-only; public page link; super admins can change the organizer (account recovery) with a required reason.
- Payouts tab shows who requested each withdrawal. The audit log highlights admin actions and shows the staff role.
- WhatsApp alerts to the committee: a withdrawal was requested (to treasurers and other organizers), your role changed or you were removed, you are now the organizer. Three new WhatsApp templates (15 in total, see docs/whatsapp-templates.md).
- Event handover: the organizer can make a committee member the organizer (Committee tab, "Make organizer"); the old organizer stays as a helper. Not allowed while a withdrawal is in progress.
- Account recovery: a super admin can make a new phone number the organizer after checking the person's ID; the old organizer is removed and the reason is kept in the audit log.
- Database change: migration 010 (admin roles, step-up time on sessions, setting proposals). Existing admins became super admins.
- 9 new automated tests (59 in total).
<!-- End of v1.21 -->

<!-- Changes made in v1.20 (17 Nov 2026) -->
### v1.20 · 17 Nov 2026 · Roles and permissions (RBAC) on every event, and Log out in Admin

> Happened in **v1.20**, not in this version.

- One permission table (src/lib/permissions.ts) now decides what each role may do on an event. Every page, tab, button and server action uses it, and the server always checks again.
- Organizer: runs the event (details, settings, committee, pledge changes, messages, withdrawal requests, billing, documents). Records cash only while the event has no treasurer.
- Treasurer: the money only. Records and reverses cash, sees the ledger and exports, gives the second approval on withdrawals. No Settings tab; cannot change the event, the committee or request withdrawals.
- Helper (was "Viewer"): sees progress and the pledge list with phone numbers hidden, and shares the event. No ledger, exports, withdrawals or money actions.
- Ahadi admin who is not on the committee: read-only view of the event.
- Fixed (security): helpers could download the full exports (with every phone number) through the export link. Exports are now organizer and treasurer only.
- Fixed (security): an organizer could add a second owner, or re-add their own number with a lower role and lose control of the event. Now there is one organizer per event; committee members are treasurers or helpers; nobody can change their own role or remove the organizer.
- Separation of duties: once a treasurer is added, only the treasurer records or reverses cash, and the person who asks for a withdrawal can never approve it.
- Each event shows "Your role: …" under its title and a short explanation of what that role can do. The account badge says Organizer, Committee or Admin.
- Opening a page your role may not use sends you to the event's home page; people outside the committee get "not found".
- Admin panel: Log out button on every admin page.
- 4 new automated tests for roles (50 tests in total).
<!-- End of v1.20 -->

<!-- Changes made in v1.19 (16 Nov 2026) -->
### v1.19 · 16 Nov 2026 · Organizer switch: show or hide amounts on the event page

> Happened in **v1.19**, not in this version.

- New switch in Settings: "Show amounts on the event page" (on by default, so existing events look the same).
- When it is off, the public event page shows no money at all (no raised, pledged, target or progress ring). It shows how many people have pledged instead.
- The organizer's own dashboard, ledger and reports still show every amount. Pledgers still see their own pledge and balance.
- Database change: migration 009 adds events.show_amounts (applied automatically when the server starts; no data is lost).
- Wording in English, Swahili and Luganda.
<!-- End of v1.19 -->

<!-- Changes made in v1.18 (15 Nov 2026) -->
### v1.18 · 15 Nov 2026 · No money amounts on homepage event cards

> Happened in **v1.18**, not in this version.

- Homepage "Happening on Ahadi" cards and the featured hero card no longer show the amount raised, the target or a progress bar. They show the event date and the number of supporters instead.
- The amounts are removed from the homepage data itself, not just hidden, so they cannot be read from the page source either.
- The featured hero card is now the celebration with the most supporters (it used to be the one closest to its target).
- The event page itself still shows progress to the people who open it.
<!-- End of v1.18 -->

<!-- Changes made in v1.17 (15 Nov 2026) -->
### v1.17 · 15 Nov 2026 · Health check fixes: deployable build, faster feel, event editing, account name, automatic reminders

> Happened in **v1.17**, not in this version.

- Fixed: the production build failed on the "Open my events dashboard" and "My pledges" switch links (they were pre-rendered at build time). The app can now be built for a real server.
- Fixed: amounts of zero could show as "UGX -0" on My events.
- New friendly error screen ("Something went wrong. Nothing was lost.") with Try again, Back and Home, plus a plain last-resort screen if the whole app fails.
- Loading placeholders (grey blocks) appear at once when moving between pages, so taps never look frozen on slow networks.
- Smoother navigation: receipt, event and "Back to home" links switch pages without a full reload. Links that start or end a pledger session are unchanged.
- Organizers can edit an event after creating it: Settings → Event details (cover photo, title, date, place details, target, story). The event link never changes, so shared links, QR codes and pledge cards keep working. Every change is recorded in the audit log with before/after values; verified events show a note that changes may be reviewed.
- New My account page (tap your badge): set your name, see the phone/email you log in with. My events asks once for a name if none is set, so "Organised by" can appear on pledge cards.
- Reminders and payment checks now run automatically inside the server (INTERNAL_CRON=true): payments every 2 minutes, reminders every 15 minutes, reconciliation daily at 02:00 Kampala.
- New TODO.md lists what must be done before real users (on-screen codes off, real web address, cron secret, WhatsApp and payment providers, hosted database).
<!-- End of v1.17 -->

<!-- Changes made in v1.16 (14 Nov 2026) -->
### v1.16 · 14 Nov 2026 · Better pledge card: photo framing, invitation and trust details

> Happened in **v1.16**, not in this version.

- Portrait cover photos are framed from the upper part, so faces and heads are no longer cut off on the pledge card.
- The photo area now grows or shrinks to fit the text, so long event names never run into the QR code.
- The category chip (e.g. "Birthday & graduation") is replaced by a short invitation matched to the event: "You're invited to pledge" (celebrations), "Join us, make a pledge" (community and other) and "Please stand with us" (hospital and funeral).
- "Organised by {name}" appears on the card when the organiser has a name on their account, so people can see who is asking.
- A green "Verified" chip appears on the card for events whose documents Ahadi has checked.
- New wording in English, Swahili and Luganda.
<!-- End of v1.16 -->

<!-- Changes made in v1.15 (14 Nov 2026) -->
### v1.15 · 14 Nov 2026 · QR code only on the pledge card

> Happened in **v1.15**, not in this version.

- Removed the separate "QR code - print it or show it at meetings" box from the Share tab. The QR code now appears only on the pledge card picture, which can be downloaded for printing.
- The Share tab now shows: Share on WhatsApp, Event link with Copy link, and the Pledge card.
<!-- End of v1.15 -->

<!-- Changes made in v1.14 (14 Nov 2026) -->
### v1.14 · 14 Nov 2026 · Shareable pledge card for WhatsApp

> Happened in **v1.14**, not in this version.

- New "Pledge card" on the organizer's Share tab: a ready-made picture with the event cover (or a branded gradient), event type, name, date and place, a QR code, the link and "Pay by MTN, Airtel or card".
- "Share card on WhatsApp" opens the phone's share sheet with the picture and the invite text, so it can go to chats, groups or status. On computers and older phones it saves the picture instead, to attach in WhatsApp.
- "Download card" saves the picture (1080 x 1350, sized for WhatsApp and status) for printing or sending later.
- The card is drawn on the phone itself: nothing new is stored on the server and no new library was added. Hospital and funeral events get quiet grey colours instead of gold.
- Card wording in English, Swahili and Luganda. The existing WhatsApp link button, Copy link and QR code are unchanged.
<!-- End of v1.14 -->

<!-- Changes made in v1.13 (14 Nov 2026) -->
### v1.13 · 14 Nov 2026 · Friendly My pledges for numbers without pledges

> Happened in **v1.13**, not in this version.

- A verified number with no pledges sees "You have no pledges yet" with two next steps: "Find an event to support" (jumps to the homepage events) and "Back to home".
- The account badge without a name shows the masked number once with a person icon (instead of the number twice and a "•").
- My pledges button added to the homepage banner next to "Start an event", so it is visible on phones too (the header link only shows on wider screens).
<!-- End of v1.13 -->

<!-- Changes made in v1.12 (13 Nov 2026) -->
### v1.12 · 13 Nov 2026 · My pledges as slides or list

> Happened in **v1.12**, not in this version.

- My pledges has a Slides / List switch (remembered on the phone).
- Slides: one card per pledge with the organizer's cover photo (or the event's colour banner), status, progress, pledged / paid / still to pay and a Pay / Open button. No auto-play.
- Tapping a pledge opens its page (pay, change pledge, balance, receipts) without a second code during the same visit.
<!-- End of v1.12 -->

<!-- Changes made in v1.11 (13 Nov 2026) -->
### v1.11 · 13 Nov 2026 · My pledges button on event pages

> Happened in **v1.11**, not in this version.

- Every event page has a 'My pledges' button next to 'Pledge now' / 'Give support'.
- Confirmed the 'Support Ahadi' tip is kept: shown on weddings, birthdays and community events, off for hospital and funeral events.
<!-- End of v1.11 -->

<!-- Changes made in v1.10 (13 Nov 2026) -->
### v1.10 · 13 Nov 2026 · One login, the right portal

> Happened in **v1.10**, not in this version.

- One login for everyone: numbers that run events go to the organizer dashboard (with a 'My pledges' tab); numbers that only pledge go to the pledger portal; new numbers go to sign-up.
- 'Open my events dashboard' shown to verified pledgers who also run events.
- Badges show 'Organizer' or 'Pledger'.
- Back arrow on every page except the homepage.
<!-- End of v1.10 -->

<!-- Changes made in v1.9 (13 Nov 2026) -->
### v1.9 · 13 Nov 2026 · Code sending limits

> Happened in **v1.9**, not in this version.

- No limit while codes are shown on screen (test mode).
- Live: 30 seconds between codes, 10 per 10 minutes and 40 per day per number, all adjustable in Admin → Settings.
<!-- End of v1.9 -->

<!-- Changes made in v1.8 (13 Nov 2026) -->
### v1.8 · 13 Nov 2026 · A new code every time the portal is entered

> Happened in **v1.8**, not in this version.

- The pledge form, My pledges and the personal pledge link all need a new code on entry; leaving to an event page or the homepage locks the portal again.
- Personal pledge links show 'Verify it is you' first; the code goes to that pledge's own number (shown masked).
<!-- End of v1.8 -->

<!-- Changes made in v1.7 (13 Nov 2026) -->
### v1.7 · 13 Nov 2026 · Back arrow and account badge on pledger pages

> Happened in **v1.7**, not in this version.

- '‹ Back' on the pledge, receipt, payment and My pledges pages.
- Account badge with initials, name and masked number on the pledger's own pages.
<!-- End of v1.7 -->

<!-- Changes made in v1.6 (13 Nov 2026) -->
### v1.6 · 13 Nov 2026 · One-time code for every pledge; no reminder opt-out

> Happened in **v1.6**, not in this version.

- No permanent PIN: every pledge needs a fresh one-time code sent to the number (WhatsApp; on screen in test mode). One code allows one pledge.
- Pledgers can no longer stop reminders (no button, no STOP replies, no opt-out wording).
- Fixed: going back to an event after a 'pay later' pledge reopened the old pledge.
<!-- End of v1.6 -->

<!-- Changes made in v1.5 (13 Nov 2026) -->
### v1.5 · 13 Nov 2026 · Temporary codes and required PIN

> Happened in **v1.5**, not in this version.

- Temporary codes shown on screen while WhatsApp is not connected (OTP_SHOW_ON_SCREEN); admin panel warns while this is on.
- PIN required for every pledge. (Replaced in v1.6 by a one-time code per pledge.)
<!-- End of v1.5 -->

<!-- Changes made in v1.4 (13 Nov 2026) -->
### v1.4 · 13 Nov 2026 · Returning pledgers and My pledges (optional PIN)

> Happened in **v1.4**, not in this version.

- Returning pledgers verify their number and see a summary: pledged so far, paid, still to pay, next due date, each pledge's status.
- New 'My pledges' page (/my).
- Optional PIN to protect pledges. (Replaced in v1.5 and removed in v1.6.)
<!-- End of v1.4 -->

<!-- Changes made in v1.3 (12–13 Nov 2026) -->
### v1.3 · 12–13 Nov 2026 · Homepage showcase and event categories

> Happened in **v1.3**, not in this version.

- Homepage 'Happening on Ahadi' slideshow with folder tabs: All · Individuals & families · Churches & nonprofits · Companies & schools.
- Organizers choose 'Who is organising?' and can tick 'Show my event on the Ahadi homepage'; admins approve or decline.
- 'My events' grouped by folder tabs: All · Celebrations · Support · Community & faith · Closed.
- The homepage hero card shows a real featured event with live progress.
- Fixed a development hot-reload error ('reading call') caused by shared components.
<!-- End of v1.3 -->

<!-- Changes made in v1.2 (12 Nov 2026) -->
### v1.2 · 12 Nov 2026 · Pledger messages move to WhatsApp

> Happened in **v1.2**, not in this version.

- Pledge confirmations, receipts, reminders, organizer milestones and committee invites are sent on WhatsApp, in the pledger's language (English or Swahili).
- SMS safety net: if WhatsApp refuses or later fails to deliver, the SMS version is sent once.
- 12 WhatsApp message templates written for Meta approval (docs/whatsapp-templates.md).
<!-- End of v1.2 -->

<!-- Changes made in v1.1 (12 Nov 2026) -->
### v1.1 · 12 Nov 2026 · Login by WhatsApp code, email or Google

> Happened in **v1.1**, not in this version.

- Phone login: the 6-digit code is sent on WhatsApp, with SMS as automatic fallback.
- Email login: a 6-digit code by email (Resend), or 'Continue with Google'.
- Email / Google users add and verify a phone number before withdrawing; a committee invite for that number joins their account.
- Codes are never stored in plain text or written to the message log.
<!-- End of v1.1 -->

<!-- Changes made in v1.0 (12 Nov 2026) -->
### v1.0 · 12 Nov 2026 · Phase 1 build

> Happened in **v1.0**, not in this version.

- Built the Ahadi web app (Next.js, TypeScript, PostgreSQL) from the master build prompt: organizer sign-up with SMS code, 4-step event wizard, public event page, 3-screen pledge flow, mobile money / card payments through a built-in test gateway.
- Double-entry ledger: append-only, reversing entries only, webhook-safe and idempotent payments, daily reconciliation.
- Organizer dashboard (progress ring, filters, search), treasurer ledger with cash entries, committee roles (owner / treasurer / viewer), withdrawals with holds, second approver for hospital and funeral events, admin review.
- Exports: CSV, Excel, PDF ledger, one-page event-day report. Receipts as page, PDF and image.
- Reminders with quiet hours (21:00–07:00 Kampala), milestone notices, fraud flags, admin panel (events, flags, payouts, verifications, revenue, settings, reconciliation, audit log).
- Revenue settings editable by admin: transaction fee with 'cover the fee', Event Pass, SMS bundles, optional 'Support Ahadi' tip (off for hospital and funeral events).
- English, Luganda and Kiswahili; installable PWA; works offline without losing typed data.
- Demo data: wedding, hospital and funeral events. UI brochure (HTML and PDF).
<!-- End of v1.0 -->
