# Qaftr email

Code: `invoice-app/src/lib/email/`, sent through the Resend API with the
`RESEND_API_KEY` secret. Not Cloudflare Email Sending: its free plan only delivers to verified
addresses in the account.

Every email:
- is from `Qaftr <noreply@qaftr.com>`, with replies going to `support@qaftr.com` (payment reminders carry the
  business's name, and replies go to its owner);
- is bilingual, Arabic first;
- has both an HTML and a text part.

## What is sent

| Email | When | Code |
| --- | --- | --- |
| Welcome + confirm email | On signup (`emailVerification.sendOnSignUp`). The confirm link is valid for 24 hours, signs the user in and lands on `/workspace`. Login never requires a confirmed email. | `auth-hooks.ts` `sendWelcome` |
| Password reset | "Forgot password?" in the sign-in dialog. The link is valid for 1 hour and opens `/reset-password`. Resetting signs out other sessions. The dialog always shows the same message, so it never reveals whether an address has an account. | `auth-hooks.ts` `sendResetPassword` |
| One reminder | Daily, in the 06:00 UTC cron run (09:00 Riyadh), to users who have exactly 1 invoice created at least 7 days ago, have never been reminded, and haven't unsubscribed. At most 50 per run, and once per user. | `nudge.ts`, `nudge-db.ts`, `src/server.ts` |
| Payment reminder (Pro) | Daily, in the 07:00 UTC cron run (10:00 Riyadh), to the customer of an unpaid invoice: on its due date and 7 days later, each up to 2 days late if a run was missed or full. At most 40 per run, because password resets share Resend's daily limit. | `payment-reminders.ts`, `payment-reminders-db.ts` |

### Payment reminders

- The owner turns them on in Settings (`businesses.payment_reminders`, off by default). It needs Pro and a
  confirmed email address, because customers reply to it. They stop when Pro ends.
- Never sent for drafts, credit or debit notes, invoices with a credit note, or invoices ZATCA has not
  accepted yet.
- A row in `payment_reminders` is written before each email, so none goes out twice; it is removed if the
  email was refused, and kept if Resend did not answer, because the email may be out.
- The daily limit is shared fairly: every business's first reminder goes before any business's second.
- One run makes fewer than 50 requests, the limit on Cloudflare's free Workers plan.
- `bun scripts/payment-reminders-check.ts` checks who gets one on the dev database. It sends nothing.

## Unsubscribe

- The reminder has a signed link (`/api/email/unsubscribe?u=…&s=…`, an HMAC with
  `BETTER_AUTH_SECRET`) and `List-Unsubscribe` / `List-Unsubscribe-Post` headers for one-click
  unsubscribe in mail clients.
- GET shows a confirm button and never unsubscribes, because link scanners follow GETs. POST
  sets `email_prefs.unsubscribed_at`.
- A payment reminder has the same kind of link for the customer (`?c=…&s=…`, signed for that purpose only). POST
  sets `clients.reminders_stopped_at`: that business's reminders to that address stop, even if the customer is
  saved twice.
- Account emails (password reset, confirm) are still sent.

## When email is not set up

If `RESEND_API_KEY` is missing (tests, local dev without a key), or Resend refuses the email
(domain not verified, quota reached):
- `sendEmail()` logs and returns `{ sent: false }` (errors also go to Sentry). Signup, reset
  and save carry on.
- A reminder that wasn't sent isn't marked, so it is retried the next day.

## Owner setup (before email works in production)

1. **Set up Resend.**
   - Verify `qaftr.com` (the root domain, because the sender is `noreply@qaftr.com`) in Resend
     under Domains. "Sign in to Cloudflare" adds the DNS records.
   - Create an API key with sending access only. Store it as the Worker secret
     `RESEND_API_KEY`, and in `invoice-app/.env` to send for real from local dev.
   - Free plan: 100 emails a day (resets at midnight UTC) and 3,000 a month. Over the limit,
     Resend refuses emails, password resets included.
     [Limits](https://resend.com/docs/knowledge-base/account-quotas-and-limits).
   - DNS left from the Cloudflare Email Sending trial (2026-12-18): records on
     `cf-bounce.qaftr.com`, which nothing uses now, and `_dmarc.qaftr.com` with `p=reject`.
     Any tool that sends as @qaftr.com must pass DMARC, or its mail is rejected.
2. **Create the `email_prefs` table on production** (`drizzle/0005_email_prefs.sql`).
   - Migration `0004_polar_billing` was applied to both production and dev, but never recorded
     in `drizzle.__drizzle_migrations`, so `scripts/migrate.ts` would fail on 0004.
   - Either run the 0005 SQL directly (as was done on dev on 2026-12-17), or first record
     0004 in the migrations table.
3. **Once deployed**, the 2 existing users who qualify each get one reminder at the next
   06:00 UTC run.
