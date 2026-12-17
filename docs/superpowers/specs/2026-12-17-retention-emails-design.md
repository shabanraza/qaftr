# Bring users back after their first invoice

## Why

Production on 2026-12-17: 2 real users. Each signed up, saved one invoice, and never came back.
Neither verified their email. Qaftr sends no email at all, and has no password reset, so
someone who closes the tab can't be reached, and someone who forgets their password can't
get back in.

## Goals

1. **Password reset**: "Forgot password?" in the sign-in dialog, a reset email, and a
   `/reset-password` page to set a new password.
2. **Welcome email on signup**: it confirms the address in the same click, and links to the
   workspace and "Create your next invoice".
3. **One nudge email** 7 days after a user's only invoice, if they haven't made another. Sent
   once per user, with a one-click unsubscribe.
4. **After saving**: the saved-invoice page shows "Saved" with links to create the next
   invoice and to open the workspace.

## Non-goals and anti-goals

- No marketing or bulk email, no newsletters, and no more than one nudge per user.
- Logging in never requires a verified email. That would add friction for the very users
  we're trying to keep.
- An email failure never breaks signup, sign-in or save. It is logged and reported to
  Sentry, and nothing else happens.
- Password reset never reveals whether an email address has an account.

## Approaches

- **Cloudflare Email Sending through a Worker binding (picked)**: the app already runs on
  Cloudflare, so there's no API key or new vendor. qaftr.com still has to be set up for
  sending (DNS records), which only the owner can approve.
- **Resend / Postmark over HTTP**: a new vendor, an API key secret and another bill. No
  advantage here.
- **No email, in-app only (the post-save banner)**: can't reach anyone who has left. Kept
  only as goal 4.

## Decisions (my calls)

- **Bilingual emails**, Arabic first, then English. There's no language stored per user, and
  the audience is Saudi.
- **Sender**: `Qaftr <noreply@qaftr.com>`, with replies going to `support@qaftr.com` (which
  already forwards to the owner).
- **Nudge rule**: the user has exactly 1 invoice, it was created at least 7 days ago, no
  nudge has been sent to them, and they haven't unsubscribed.
  - It runs from the existing hourly cron, only in the 06:00 UTC run (09:00 Riyadh), so the
    database isn't woken more often than it is now.
  - At most 50 nudges per run.
- **New table `email_prefs`** (`user_id`, `nudge_sent_at`, `unsubscribed_at`). The migration
  runs on `dev`; `production` only with the owner's OK.
- **Unsubscribe**: an HMAC-SHA256-signed link built with `BETTER_AUTH_SECRET`. GET shows a
  confirm page, and POST handles one-click unsubscribe from the `List-Unsubscribe` header.
- **Without the `EMAIL` binding**, or before the domain is onboarded, sending is skipped with
  a log line. The code can therefore ship before DNS is ready.

## Owner steps (not code)

- Onboard qaftr.com for Email Sending: Cloudflare dashboard → Email → Sending, or
  `wrangler email sending enable qaftr.com`. This adds SPF and DKIM records.
- Approve running the `email_prefs` migration on `production`.
- Once deployed, the 2 existing users will each get one nudge, because both qualify.
