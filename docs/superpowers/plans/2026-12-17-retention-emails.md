# Retention emails Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bring users back after their first invoice, with password reset, a welcome and verify email, one 7-day nudge, and a "Saved" banner.

**Architecture:** A small `src/lib/email/` module holds the pure templates and a `sendEmail()` that wraps the Cloudflare `EMAIL` binding. If the binding is missing, `sendEmail()` skips the send, and it never throws. better-auth calls the module for the reset and verify emails, and the hourly cron runs a nudge job once a day. Unsubscribe is a signed link handled by a TanStack server route.

**Tech Stack:** TanStack Start, better-auth 1.6.14, drizzle (pg), Cloudflare Email Sending binding, vitest.

**Spec:** `docs/superpowers/specs/2026-12-17-retention-emails-design.md`

## Global Constraints

- **Sender:** `{ email: "noreply@qaftr.com", name: "Qaftr" }`, with `replyTo: "support@qaftr.com"`.
- **Email format:** every email is bilingual (Arabic first, `dir="rtl"`, then English) and has both `html` and `text`.
- **Escaping:** user names are HTML-escaped in emails.
- **Failures:** email failures never throw into auth or save flows. They go to `console.error` and `captureServerError(e, 'email')`.
- **Login:** never requires a verified email (`requireEmailVerification` stays false).
- **Nudge:** at most once per user. Unsubscribed users get nothing but auth emails.
- **Tests:** run only the new or changed tests with `bunx vitest run <paths>` (from `invoice-app`), and do not run Playwright.
- **Copy:** plain, direct copy, and no government affiliation implied.

## Review Focus

1. **Reset requested for an unknown email**: the same "check your inbox" message as for a known one. Task 3 tests this.
2. **Unsubscribe link tampered, or for another user**: the request is rejected with 400 and nothing is written. Task 4 tests this.
3. **Names containing `<script>` or Arabic text**: escaped in the HTML, and kept as-is in the text version. Task 1 tests this.
4. **Cron runs at a non-06 UTC hour**: the nudge job doesn't touch the database. Task 4 tests this.
5. **`EMAIL` binding missing in dev or preview**: `sendEmail` returns `{ sent: false }` and doesn't throw. Task 1 tests this.

---

### Task 1: Email module (templates + sender)

**Files:**
- Create: `src/lib/email/templates.ts`, `src/lib/email/send.ts`, `src/lib/email/templates.test.ts`, `src/lib/email/send.test.ts`
- Modify: `wrangler.jsonc` (add `"send_email": [{ "name": "EMAIL" }]`)

**Interfaces (produces):**
- `type EmailContent = { subject: string; html: string; text: string }`
- `resetPasswordEmail({ name: string; url: string }): EmailContent`
- `welcomeEmail({ name: string; verifyUrl: string; siteUrl: string }): EmailContent`, with links to `${siteUrl}/workspace` and `${siteUrl}/workspace/new-invoice`
- `nudgeEmail({ name: string; siteUrl: string; unsubscribeUrl: string }): EmailContent`
- `sendEmail(to: string, content: EmailContent, opts?: { headers?: Record<string,string>; binding?: EmailBinding }): Promise<{ sent: boolean }>`
  - `binding` defaults to `env.EMAIL` from `cloudflare:workers`.

**Steps:**
- [ ] Write tests. Each template:
  - has the Arabic text before the English text;
  - puts its URL in both `html` and `text`;
  - escapes `<script>` in `name` in `html`.
- [ ] Write tests for `sendEmail`:
  - with a fake binding, it calls `send` with `from`, `replyTo`, `to`, `subject`, `html`, `text` and `headers`;
  - with no binding, it returns `{ sent: false }`;
  - when the binding throws an error with `code: 'E_SENDER_DOMAIN_NOT_AVAILABLE'`, it returns `{ sent: false }` and doesn't throw.
- [ ] Run the tests: they fail. Implement. Run the tests: they pass. Commit.

### Task 2: Welcome and verify email on signup

**Files:**
- Modify: `src/lib/auth.ts`
- Create: `src/lib/email/auth-hooks.ts`, `src/lib/email/auth-hooks.test.ts`

**Interfaces:**
- Produces `sendWelcome({ user, url }): Promise<void>` and `sendResetPassword({ user, url }): Promise<void>`. They use `siteUrl` from `process.env.BETTER_AUTH_URL`, falling back to `https://qaftr.com`.
- `auth.ts` changes:
  - `emailVerification: { sendOnSignUp: true, autoSignInAfterVerification: true, sendVerificationEmail: ({user,url}) => sendWelcome(...) }`
  - `emailAndPassword.sendResetPassword: ({user,url}) => sendResetPassword(...)`
  - `revokeSessionsOnPasswordReset: true`

**Steps:**
- [ ] Test: each hook calls `sendEmail` with `user.email` and the matching template content (mock `./send`). Each hook resolves even when `sendEmail` rejects.
- [ ] Run: fail. Implement, then wire into `auth.ts`. Run: pass. Commit.

### Task 3: Forgot password UI and `/reset-password` page

**Files:**
- Modify: `src/components/instant-invoice/AuthGateDialog.tsx` (sign-in mode: a "Forgot password?" link that switches to `mode="forgot"` with an email-only form)
- Create: `src/routes/reset-password.tsx`, `src/components/auth/ResetPasswordForm.tsx`, `src/components/auth/ResetPasswordForm.test.tsx`
- Modify: the `AuthGateDialog` tests (find them with `grep -l AuthGateDialog src/**/*.test.tsx`; add a new `AuthGateDialog.test.tsx` if none covers it directly)

**Interfaces:**
- Forgot mode calls `authClient.requestPasswordReset({ email, redirectTo: '/reset-password' + langSuffix })`.
  - It always shows the same sent message (AR: "إذا كان هذا البريد مسجلاً لدينا، أرسلنا إليه رابطاً لتعيين كلمة مرور جديدة." EN: "If this email has an account, we've sent it a link to set a new password.").
- `ResetPasswordForm({ token: string | undefined; lang })`:
  - calls `authClient.resetPassword({ newPassword, token })` with `minLength` 8;
  - on success, shows a done message and a link to `/workspace`;
  - with a missing token or `INVALID_TOKEN`, shows "This link has expired. Request a new one." with a link back.
- The `/reset-password` route has `validateSearch` with `token?` and `lang?`, uses `MarketingLayout`, and sets `noindex`. Check how `buildMarketingHead` handles noindex.

**Steps:**
- [ ] Dialog tests:
  - "Forgot password?" is visible in sign-in mode only;
  - submitting calls `requestPasswordReset`;
  - the same message shows when the mock returns an error.
- [ ] Form tests:
  - success shows the done message;
  - a missing token shows the expired message;
  - a password under 8 characters isn't submitted.
- [ ] Run: fail. Implement. Run: pass. Commit.

### Task 4: Nudge job, `email_prefs` and unsubscribe

**Files:**
- Modify: `src/db/schema.ts` (add `emailPrefs`)
  - Columns: `user_id` text, primary key, references `user.id` on delete cascade; `nudge_sent_at` timestamp; `unsubscribed_at` timestamp.
- Create: the migration from `bun run db:generate` (`drizzle/0005_*.sql`)
- Create: `src/lib/email/unsubscribe.ts` (+ test)
  - `signUnsubscribe(userId, secret): Promise<string>` returns base64url HMAC-SHA256.
  - `verifyUnsubscribe(userId, sig, secret): Promise<boolean>` compares in constant time.
  - `unsubscribeUrl(siteUrl, userId, secret): Promise<string>` returns `${siteUrl}/api/email/unsubscribe?u=${userId}&s=${sig}`.
- Create: `src/lib/email/nudge.ts` (+ test)
  - `shouldRunNudge(now: Date): boolean`: true when `now.getUTCHours() === 6`.
  - `runNudge(deps: { findCandidates(before: Date, limit: number): Promise<{ userId; email; name }[]>; markSent(userId: string, at: Date): Promise<void>; send: typeof sendEmail; siteUrl; secret; now: Date }): Promise<{ sent: number; failed: number }>`
  - Candidates are queried with `before = now - 7 days` and `limit = 50`.
  - Mark a user as sent only when `send` returns `{ sent: true }`. A skipped send leaves them a candidate for the next day.
- Create: `src/lib/email/nudge-db.ts`
  - Drizzle implementations of `findCandidates` and `markSent` (upsert).
  - Candidate SQL: user has exactly 1 invoice, that invoice has `created_at <= before`, there is no `email_prefs` row with `nudge_sent_at` or `unsubscribed_at` set, ordered by `user.created_at`, `LIMIT` limit.
- Create: `src/routes/api/email/unsubscribe.ts`
  - GET with a valid signature: an HTML page (bilingual) with a "Confirm unsubscribe" form that POSTs.
  - POST with a valid signature (from the query string; body `List-Unsubscribe=One-Click` or the form): upsert `unsubscribed_at` and return 200 with a done page.
  - Invalid signature: 400, and nothing is written.
- Modify: `src/server.ts`. In `scheduled`, also run `scheduledNudge(new Date(controller.scheduledTime))` when `shouldRunNudge` is true, with its own catch.
- Nudge headers:
  - `List-Unsubscribe: <url>`
  - `List-Unsubscribe-Post: List-Unsubscribe=One-Click`

**Steps:**
- [ ] Unsubscribe tests:
  - a signature round-trips;
  - another user's signature fails;
  - a tampered signature fails.
- [ ] Nudge tests:
  - `shouldRunNudge` is true at 06 UTC only;
  - `runNudge` passes `before` = now − 7 days and `limit` 50;
  - it marks only sent users;
  - it counts failed sends;
  - it puts the unsubscribe headers on each email.
- [ ] Run: fail. Implement. Run: pass.
- [ ] Generate the migration and check the SQL by eye.
- [ ] Run it on the **dev** branch only: `bun scripts/migrate.ts` with `.env` set to dev.
- [ ] Check `findCandidates` against dev with one quick query.
- [ ] Commit.

### Task 5: "Saved" banner after first save

**Files:**
- Modify: `src/components/instant-invoice/InstantInvoiceTool.tsx` (marketing variant: navigate with `search: { ...langSearch, saved: 1 }`)
- Modify: `src/routes/invoices/$id.tsx` (extend `validateSearch` with an optional `saved`; when it is set, show an `Alert` with:
  - AR: "تم حفظ الفاتورة. بياناتك التجارية محفوظة، فالفاتورة القادمة أسرع."
  - EN: "Invoice saved. Your business details are kept, so the next one is quicker."
  - Two links: "Create next invoice" to `/workspace/new-invoice`, and "Open workspace" to `/workspace`.)
- Test: extend the existing `InstantInvoiceTool` save test (it navigates with `saved: 1`). The route component is checked in the browser.

**Steps:**
- [ ] Test, then fail, implement, pass, commit.

### Task 6: Docs, review, checks

- [ ] Update `docs/ANALYTICS.md` only if events are added (none are planned).
- [ ] Add `docs/EMAIL.md`: what is sent and when, the binding, the owner steps from the spec, and how to unsubscribe.
- [ ] Run a code-reviewer agent on the branch diff, then fix what it confirms.
- [ ] Run `bunx vitest run src/lib/email src/components/auth src/components/instant-invoice`.
- [ ] Run lint on the changed files, then `bun run build`.
- [ ] Browser check on the dev server: the dialog's forgot mode, `/reset-password` with no token, the saved banner, and the unsubscribe GET with a bad signature.
- [ ] Commit, then push the branch, only if the owner asks.
