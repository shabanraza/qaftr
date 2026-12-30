# Qaftr analytics (GA4 + Consent Mode v2)

Code: `invoice-app/src/lib/analytics/` (config, consent, track, listeners, hook),
`invoice-app/src/components/analytics/` (ConsentBanner, AnalyticsListeners),
injected from `src/routes/__root.tsx`.

## When GA loads

GA is injected only when **both** hold (`shouldLoadAnalytics` / `isProductionHost`):

- `VITE_GOOGLE_ANALYTICS_ID` (default `G-LKFPFV4QSK`) is a valid `G-XXXX` ID, and
- the page host is the `VITE_SITE_URL` host or its `www.` variant (`qaftr.com`,
  `www.qaftr.com`). Never on `localhost`, `127.0.0.1`, `*.localhost`, `*.workers.dev`,
  `*.pages.dev` previews or other subdomains (e.g. staging).

The check runs in a small inline `<head>` script (host list baked in at build time),
so previews of the same build stay clean. Set `VITE_GOOGLE_ANALYTICS_ID=` (empty) to
disable GA entirely.

## Consent Mode v2

Order in the head script (before gtag.js loads):

1. `gtag('consent','default',{ad_storage, ad_user_data, ad_personalization, analytics_storage: 'denied', wait_for_update: 500})`, for every region.
2. If the visitor previously accepted: `gtag('consent','update',{analytics_storage:'granted'})`.
3. `gtag('js', …)`, `gtag('config', ID)`, then gtag.js is loaded async.

This is **advanced** Consent Mode: before/without consent, GA receives cookieless
pings only (used for GA4 behavioural modelling); no `_ga` cookies are set.

Banner (`ConsentBanner`): bottom, fixed (no layout shift), client-only, AR/EN with
correct `dir`, Accept and Reject with identical styling. Shown only when GA actually
loaded and no choice is stored. Choice is stored in `localStorage`
(`qaftr:analytics-consent` = `granted` | `denied`, wrapped in try/catch; if storage
is blocked the banner simply asks again next visit).

- Accept → `consent update {analytics_storage: 'granted'}`. Ad signals stay denied
  (Qaftr runs no ads; revisit if Google Ads is added).
- Reject → all four signals `denied`.

To let visitors change their mind later, clear the key (a "Cookie settings" link
calling `localStorage.removeItem('qaftr:analytics-consent')` + reload would do).

## Events

Every event automatically gets `region` (`sa` | `ae`, from `/ae`) and `lang`
(`ar` | `en`, from `?lang`). Params are categories/counts only: `track()` drops
keys like name/email/phone/trn/address and any string containing an email or
9+ digit run. Never send names, emails, TRNs, invoice numbers or amounts.

| Event | Params | Fired when |
| --- | --- | --- |
| `invoice_pdf_download` | `tool` (`home_instant` \| `fatora` \| `workspace` \| `uae_invoice_generator`), `invoice_type` (`simplified` \| `full`), `line_count`, `currency` (`SAR` \| `AED`) | PDF generated successfully (home instant invoice, `/tools/fatora`, workspace new invoice, `/ae/tools/invoice-generator`) |
| `document_pdf_download` | `tool` (`receipt_voucher` \| `quotation` \| `credit_note` \| `non_tax_invoice` \| `salary_certificate`), `output_lang` (`ar` \| `en` \| `bilingual`), `currency` (`SAR`), `line_count` (quotation, credit note, non-tax invoice), `payment_method` (receipt: `cash` \| `bank_transfer` \| `cheque` \| `card`), `reason` (credit note: Article 40(1) case code) | PDF generated on a saved quote in the workspace (`tool=quotation`), `/tools/receipt-voucher`, `/tools/quotation`, `/tools/credit-note`, `/tools/non-tax-invoice`, `/tools/salary-certificate`. The non-tax invoice "Create a tax invoice" link sends `cta_click` with `cta=non_tax_to_tax_invoice`. The quotation "Convert to tax invoice" link sends `cta_click` with `cta=quotation_to_invoice` |
| `invoice_save_click` | `tool`, `signed_in` (bool) | "Save" clicked on a valid draft (Saudi instant invoice) |
| `whatsapp_share` | `tool` (`home_instant` \| `fatora` \| `workspace`) | WhatsApp share actually opened: instant invoice (valid draft only), workspace invoice page, dashboard reminder |
| `paywall_view` | `source` (`billing`) | A free user sees the Pro plans on `/workspace/billing` with checkout open (once per page view) |
| `begin_checkout` | `interval` (`monthly` \| `yearly`) | Upgrade button clicked on `/workspace/billing`, before the redirect to Polar |
| `pro_activated` | `interval` (`web`) | Back from Polar and Pro is now on (`?checkout=success` and plan is Pro), once per page view. This is the purchase signal; Polar's webhook does the real activation. No amounts are sent |
| `sign_up` | `method` (`email`), `source` (`invoice` \| `general`) | `authClient.signUp.email` returned without error in `AuthGateDialog` (UI layer; auth internals untouched) |
| `tool_used` | `tool` (`vat_calculator` \| `trn_checker` \| `zatca_wave_checker` \| `zatca_qr_decoder` \| `zatca_xml_validator` \| `end_of_service_calculator` \| `gosi_calculator` \| `uae_vat_calculator` \| `uae_trn_checker` \| `uae_readiness_quiz`), `result` (mode / `valid`/`invalid` / status or phase; QR decoder: `phase1_ok` \| `phase1_issues` \| `phase2_ok` \| `phase2_issues` \| `invalid`; XML validator: `simplified_ok` \| `simplified_issues` \| `standard_ok` \| `standard_issues` \| `unknown_ok` \| `unknown_issues` \| `invalid` — outcome only, never invoice data; end-of-service calculator: the reason code; GOSI calculator: `legacy` \| `new_entrant` \| `non_saudi` — never salary figures) | Live tools (calculators, TRN checkers, QR decoder, XML validator): once a result has been stable for 1.5 s, and not again for the same result. Submit tools (wave checker, readiness quiz): on each submitted result |
| `cta_click` | `cta` (link path/hash or `data-cta` name), `cta_location` (`header` \| `nav` \| `main` \| `footer` \| `dialog` \| `page`) | Click on any `.qaftr-btn-primary` or `[data-cta]` element (one delegated listener; add `data-cta="name"` to tag more) |
| `cta_click` (wave reminder) | `cta` (`wave_reminder_ics` \| `wave_reminder_google` \| `wave_reminder_whatsapp`), `cta_location` (`wave_checker_result`) | `/tools/zatca-wave-checker` result with a future deadline: "Add to calendar (.ics)" download, "Add to Google Calendar" link, "Send to my accountant on WhatsApp" link. Client-only; no email/phone is collected and nothing is sent to Qaftr |
| `zatca_connect_start`, `zatca_connect_success` | `environment` (`sandbox` \| `simulation` \| `production`), `mode` (`connect` \| `renew`) | `/workspace/business`: a valid form was sent; the device is connected, or its certificate renewed |
| `zatca_connect_failed` | `environment`, `mode`, `error_code` | The same, refused or failed |
| `zatca_send_result` | `environment`, `invoice_type` (`simplified` \| `full`), `document` (`invoice` \| `credit_note` \| `debit_note`), `trigger` (`automatic`: the page sent a newly saved invoice \| `manual`: a button), `result` (`cleared` \| `cleared_with_warnings` \| `reported` \| `reported_with_warnings` \| `refused` \| `unavailable` \| `not_sent`), `error_code` (only with `not_sent`) | A send from the invoice page ended. `unavailable`: signed, and the hourly job tries again |
| `zatca_resend_click` | `environment`, `invoice_type`, `document` | "Retry sending" or "Correct and send again" clicked; a `zatca_send_result` follows |
| `zatca_limit_reached` | `environment` | The invoice page shows that this month's free ZATCA limit is reached. Such an invoice gives no `zatca_send_result` |
| `language_switch` | `from`, `to` | A navigation changes `?lang` |
| `region_switch` | `from`, `to` | A navigation moves between Saudi and `/ae` |

ZATCA events (`src/lib/zatca/track-zatca.ts`): `error_code` comes from the fixed list `ERROR_CODES`; anything else is
`OTHER`. Unlike the events above, they are sent **only after the visitor accepts** the banner, not even cookieless before.

### ZATCA results in the database

GA does not see visitors who did not accept, the hourly job, or a tab closed before the answer. For real counts use
`zatca_submissions`: one row for every invoice or note sent to ZATCA and its answer. It does not hold what never reached the
sending step (incomplete customer, signing error, free limit: Sentry has those that are failures) or connection attempts.
Clearance switched off by ZATCA (303) and the report that follows are one row.

Read-only, no personal data. A refusal with several codes gives a row for each, so do not add those rows up:

```sql
select (s.requested_at at time zone 'UTC' at time zone 'Asia/Riyadh')::date as day,
       u.env,
       case
         when s.http_status in (208, 409) or (s.http_status in (200, 202) and coalesce(s.status, '') <> 'ERROR') then 'accepted'
         when s.http_status in (200, 202) or (s.http_status = 400 and s.status is not null) then 'refused'
         when s.http_status = 401 then 'certificate refused'
         when s.http_status in (0, 429) or s.http_status >= 500 then 'unavailable'
         else 'call refused'
       end as result,
       coalesce(e.code, case when s.http_status in (200, 202, 208, 409) then '' else 'HTTP ' || s.http_status end) as code,
       count(distinct s.id) as attempts,
       count(distinct s.invoice_id) as invoices
  from zatca_submissions s
  join egs_units u on u.id = s.egs_unit_id
  left join lateral (
    select distinct m ->> 'code' as code
      from jsonb_array_elements(case when jsonb_typeof(s.errors) = 'array' then s.errors else '[]'::jsonb end) m
  ) e on true
 where s.requested_at >= now() - interval '30 days'
 group by 1, 2, 3, 4
 order by 1 desc, 2, 3, 5 desc;
```

Page views: GA4 enhanced measurement ("Page changes based on browser history
events") records SPA navigations; keep it on.

### Key events (GA4 Admin → Data display → Events → mark as key event)

- `invoice_pdf_download`
- `document_pdf_download`
- `sign_up`
- `invoice_save_click`

Register custom dimensions (Admin → Custom definitions, event scope) for `region`,
`lang`, `tool`, `invoice_type`, `currency`, `cta`, `cta_location`, `result`, `output_lang`, `payment_method`, `reason`, `environment`, `document`, `trigger`, `mode`, `error_code`, and a
custom metric for `line_count`, otherwise they are not reportable.

## Link GA4 ↔ Search Console

1. Search Console: the `qaftr.com` property must be verified (meta tag
   `google-site-verification` is already in the root head).
2. GA4 → Admin → Product links → Search Console links → Link → choose the property
   → choose the web stream → Submit. Requires GA4 Editor + Search Console owner.
3. Reports → Library → publish the "Search Console" collection. Data appears after ~48 h.

## Verify with DebugView

GA does not run on localhost/previews by design. To verify:

- **Production**: install the "Google Analytics Debugger" Chrome extension (it turns
  on `debug_mode` for your browser only), open https://qaftr.com, accept cookies, then GA4 → Admin → DebugView. Download an
  invoice, use a tool, switch language; each event should appear with `region`/`lang`.
  Also check Realtime.
- **Consent**: DevTools → Application → Local Storage → delete
  `qaftr:analytics-consent`, reload: the banner reappears. In the Network tab,
  `collect?` hits carry `gcs=G100` (denied) before accepting and `gcs=G101`
  after accepting analytics. Tag Assistant (tagassistant.google.com) shows the
  consent state per hit.
- **Locally / CI**: `e2e/analytics.spec.ts` sets `window.__qaftrAnalyticsForce = true`
  before load to run the bootstrap on localhost (gtag.js is stubbed by
  `e2e/fixtures.ts`) and asserts on `window.dataLayer`. Setting the flag from the
  console after load is too late; use the spec (`bun run e2e -- -g analytics`).
