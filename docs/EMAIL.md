# Qaftr email

Code: `invoice-app/src/lib/email/`, sent through the Cloudflare Email Sending binding
`EMAIL` (`invoice-app/wrangler.jsonc`). Design: `docs/superpowers/specs/2026-12-17-retention-emails-design.md`.

Every email:
- is from `Qaftr <noreply@qaftr.com>`, with replies going to `support@qaftr.com`;
- is bilingual, Arabic first;
- has both an HTML and a text part.

## What is sent

| Email | When | Code |
| --- | --- | --- |
| Welcome + confirm email | On signup (`emailVerification.sendOnSignUp`). The confirm link signs the user in and lands on `/workspace`. Login never requires a confirmed email. | `auth-hooks.ts` `sendWelcome` |
| Password reset | "Forgot password?" in the sign-in dialog. The link is valid for 1 hour and opens `/reset-password`. Resetting signs out other sessions. The dialog always shows the same message, so it never reveals whether an address has an account. | `auth-hooks.ts` `sendResetPassword` |
| One reminder | Daily, in the 06:00 UTC cron run (09:00 Riyadh), to users who have exactly 1 invoice created at least 7 days ago, have never been reminded, and haven't unsubscribed. At most 50 per run, and once per user. | `nudge.ts`, `nudge-db.ts`, `src/server.ts` |

## Unsubscribe

- The reminder has a signed link (`/api/email/unsubscribe?u=…&s=…`, an HMAC with
  `BETTER_AUTH_SECRET`) and `List-Unsubscribe` / `List-Unsubscribe-Post` headers for one-click
  unsubscribe in mail clients.
- GET shows a confirm button and never unsubscribes, because link scanners follow GETs. POST
  sets `email_prefs.unsubscribed_at`.
- Account emails (password reset, confirm) are still sent.

## When email is not set up

If the `EMAIL` binding is missing (tests, `vite dev`), or qaftr.com is not onboarded yet:
- `sendEmail()` logs and returns `{ sent: false }` (errors also go to Sentry). Signup, reset
  and save carry on.
- A reminder that wasn't sent isn't marked, so it is retried the next day.

## Owner setup (before email works in production)

1. **Put the Cloudflare account on the Workers Paid plan.** On Workers Free, Email Sending only
   delivers to verified destination addresses in the account, so no customer gets a welcome,
   reset or reminder email. The send fails with "destination address is not a verified
   address". Confirmed with a real send on 2026-12-18.
   [Pricing](https://developers.cloudflare.com/email-service/platform/pricing/).
   - Done on 2026-12-18: qaftr.com is onboarded for Email Sending. It added MX, SPF and DKIM
     records on `cf-bounce.qaftr.com`, and `_dmarc.qaftr.com` with `p=reject`. Any other tool
     that sends as @qaftr.com must pass DMARC, or its mail is rejected.
   - The project's Wrangler 4.98 gets a 404 from `email sending enable`; use `wrangler@latest`.
2. **Create the `email_prefs` table on production** (`drizzle/0005_email_prefs.sql`).
   - Migration `0004_polar_billing` was applied to both production and dev, but never recorded
     in `drizzle.__drizzle_migrations`, so `scripts/migrate.ts` would fail on 0004.
   - Either run the 0005 SQL directly (as was done on dev on 2026-12-17), or first record
     0004 in the migrations table.
3. **Once deployed**, the 2 existing users who qualify each get one reminder at the next
   06:00 UTC run.
