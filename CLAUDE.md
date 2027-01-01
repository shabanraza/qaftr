# Qaftr

Invoicing web app for Saudi small and medium businesses, B2B and B2C. Arabic first, English too. Live at qaftr.com.
This repository is public: no keys, personal data, customer data or business strategy in any file.

## Layout

- `invoice-app/`: the web app (TanStack Start, tRPC, Drizzle on Neon, Tailwind 4), served by a Cloudflare Worker
- `packages/shared/`: VAT, totals and ZATCA logic, used by web and mobile
- `mobile/`: the Expo app
- `spikes/zatca-sandbox/`: a throwaway proof of concept; never import from it

## Commands

Use bun. From `invoice-app/`:

- Tests: `bunx vitest run <paths>` (never `bun test` here)
- Types: `bunx tsc --noEmit`
- Browser tests: `node e2e/prod-server.mjs 9012`, then `E2E_PROD=1 bunx playwright test <spec> --workers=3`. See `invoice-app/e2e/README.md`

From `packages/shared/`: `bun test`.

Write the test first. Run the tests for what you touched; the full browser suite only when asked.

## Going live

- Merging to `main` deploys to qaftr.com. Merge only when the owner says so.
- Database changes go to the dev branch first, and to production only with the owner's OK. Never point local dev at production.
- Billing changes need the owner's explicit yes.

## Safety rules

For any ZATCA change, read `.claude/skills/zatca-einvoice/SKILL.md` first.

- A signed invoice is locked: never edit, re-sign or delete it. A retry resends the stored XML; a mistake is corrected with a credit or debit note.
- Work against the ZATCA sandbox. Use simulation or production only when the owner asks. The sandbox accepts tampered invoices, so a pass there doesn't prove a signature is right.
- ZATCA signing keys, certificate secrets and tokens stay on the server, encrypted. Never log them or send them to a browser or the mobile app.
- Every API procedure that touches business data checks that the signed-in user may access that business.
- Webhooks prove who sent them before doing anything: Polar by its signature, RevenueCat by its shared secret.
- The server reads `entitlements` to know who is on Pro. Polar (web) and RevenueCat (mobile) both write to it.
- Never edit a migration that has been applied. Change `src/db/schema.ts`, run `bun run db:generate`, and read the SQL.
- The database driver has no interactive transactions: use one atomic SQL statement, as `lib/zatca/egs-store.ts` does. Keep the cron hourly; running it more often keeps Neon awake and costs money.
- Never put customer names in error messages. No analytics cookies before consent: Google tags start in the denied state (`docs/ANALYTICS.md`).
- VAT calculation, validation and ZATCA XML, signing and QR code live in `packages/shared` with a test beside them; never copy that logic into an app.
- `src/routeTree.gen.ts` is generated: don't edit it.

## Product rules

- Draft invoices never count in sales, VAT, Reports or the CSV file (`isIssued` in `lib/workspace/money-totals.ts`).

- Saudi Arabia is the focus. `/ae` (UAE) stays free tools only: no accounts, no e-invoicing service.
- Free plan: 3 saved invoices a month. Pro: SAR 39 a month or SAR 349 a year, unlimited. In code the limit is `FREE_INVOICE_LIMIT`; reuse it, never write the number again. Everything that saves an invoice, a converted quote included, calls `requireInvoicePlace` (`lib/billing/plan.ts`) first.
- Pro also removes the Qaftr line from PDFs and WhatsApp messages, and emails payment reminders to customers (`docs/EMAIL.md`). The Pro card lists only what has shipped.
- Don't write "VAT included" next to the price until the payment provider confirms it.
- Never say or imply that ZATCA approves, accredits or endorses Qaftr. `copy-positioning.test.ts` guards this.
- Freelancer wording belongs only on search-traffic pages.
- Every tax or labour-law statement shown to users needs an official source in `docs/REGULATORY_CLAIMS_2026-11-13.md`.
- Terms: Saudi pages say البائع / المشتري, "VAT number" and الرقم الضريبي. UAE pages say Supplier / Recipient, "TRN" and رقم التسجيل الضريبي. Arabic is Modern Standard, with Arabic-Indic digits on Saudi pages.

## Design rules

- Compact and flat, like accounting software: white content area, thin lines, 8px corners, brand green. No card inside a card, no dark mode.
- Every workspace page uses `<WorkspacePage>` for the space on both sides, `<ListTable>` for tables, and `<WorkspaceBar>` for the buttons at the bottom of a form or document. The dashboard, Invoices, Quotes, Customers and Reports also show their figures in soft cards (`<StatStrip>`). Change those parts, never one page.
- Public marketing and tool pages are roomier than the workspace, with centred section headings. Every FAQ is one centred column (`ToolFaqSection`).
- The page name goes in the slim top bar. No second page header, and no text that explains the obvious.
- Invoice Preview shows only the invoice, never the form beside it.
- WhatsApp always uses `components/ui/whatsapp-icon.tsx`, in its own green. An icon-only button needs an accessible name.
- Paid, unpaid and overdue use the shared status colours (`documentBadge`, `STATUS_TONE`).
- Everything works in Arabic (right to left) and English, at 375px and 1536px.

## Documents

One subject, one document. These are the only ones:

| Subject | Document |
| --- | --- |
| Tax and law statements, with sources | `docs/REGULATORY_CLAIMS_2026-11-13.md` |
| ZATCA Phase 2: decisions, build state | `docs/PHASE_C_PLAN_2026-11-13.md` |
| ZATCA Phase 2: how the portal and API behave | `docs/ZATCA_DEVELOPER_PORTAL_RESEARCH_2026-11-09.md` |
| Billing | `docs/POLAR_BILLING_2026-11-17.md` |
| Email | `docs/EMAIL.md` |
| Analytics events | `docs/ANALYTICS.md` |
| Error monitoring | `docs/SENTRY_ERROR_MONITORING_2026-11-27.md` |

- When behaviour changes, update its document, and this file if a rule changed, in the same pull request.
- Don't commit plans, audits, QA reports or research. Keep them in the pull request or outside the repository.
- If a document disagrees with the code or this file, the code and this file win: fix the document. An instruction from the owner beats all three; record it here.
