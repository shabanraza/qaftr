# Phase C: ZATCA Phase 2 e-invoicing, Saudi Arabia only (2026-11-13)

Data model: `invoice-app/src/db/schema.ts`. Signing: `packages/shared/src/zatca-phase2/` (UBL builder, hash, XAdES
signature, QR, CSR, API client).

## 1. Decision summary

**Scope: Saudi Arabia only.** Qaftr builds ZATCA Phase 2 (integration) in-house. ZATCA licenses no solution providers, each taxpayer
onboards its own EGS units with a Fatoora OTP, and the signing stack already exists in `packages/shared`.

**UAE: no e-invoicing service.** Providing UAE e-invoicing requires Ministry of Finance accreditation (see the appendix), which
needs a UAE entity, 2 years' experience, Peppol certification, ISO 27001/22301 and AED 12.5M of insurance. We will not pursue it.
The `/ae` section stays as free tools that need no official certification: the PDF tax-invoice generator, TRN format checker,
5% VAT calculator, readiness quiz and the 2027 guide. They say plainly that Qaftr is not an ASP, and they promise no UAE account features.

**Decided by the owner, 2026-12-30:**

- The free plan sends 3 invoices a month to ZATCA (`FREE_INVOICE_LIMIT`).
- A refused invoice that is never corrected keeps its place in the 3.
- Credit and debit notes stay outside the limit.
- Automatic sending is on by default.
- Prices follow what ZATCA allows. ZATCA sets no limit on the decimals of a unit price (XML Implementation Standard v1.2, §7.3; Detailed
  Technical Guideline v2, §7 Business FAQs); line amounts and totals have 2. Qaftr saves prices with 2, so for now a new price may have at
  most 2 (`priceDecimalsOk`, shared): the form and the server refuse more and never round. Older documents stay as they are. Allowing more
  needs a wider `unit_price` column.

**Open to an accountant's correction:** Reports group by the date the user entered, not the e-invoice date. This is our choice, not a tax
rule, and is not presented to users as one.

## 2. Saudi Arabia: no licence needed (verified)

- ZATCA: "Taxpayers may choose any e-invoicing solution provider as long as it is compliant with the e-invoicing requirements." ZATCA
  also says it considers the taxpayer compliant "even if the solution provider is not listed on the indicative list".
  Source: <https://zatca.gov.sa/en/E-Invoicing/Pages/default.aspx>
- **Optional.** There is a voluntary **Solution Providers Directory** for providers that pass ZATCA's qualification. It is "not considered as an
  approval by ZATCA" and is "non-legally binding". Listing is optional, but it helps marketing; apply after the first production customers.
  Source: <https://zatca.gov.sa/en/E-Invoicing/SolutionProviders/Pages/SolutionProvidersDirectory.aspx>
- Taxpayer flow: OTP from Fatoora → CSR → compliance CSID → compliance checks → production CSID.

## 3. Build order

1. **Done in this branch:** the database schema and migration `0002_zatca_phase2` (EGS units, encrypted credentials, submission log,
   ZATCA invoice columns, structured seller and buyer addresses, and line VAT categories). Tested on a local Postgres, both
   fresh and db:push-style.
2. **Done:** envelope encryption in `invoice-app/src/lib/zatca/credential-crypto.ts`. Each credential gets a random data key, and each field is
   sealed with AES-256-GCM, bound to its credential id and column. The data key is wrapped by `ZATCA_KEK_V{n}`, chosen by
   `ZATCA_KEK_CURRENT`, and `rewrapCredential` handles rotation. Before onboarding goes live, create the secrets:
   `wrangler secret put ZATCA_KEK_V1` (a 32-byte base64 value from `generateKekBase64()`) and `wrangler secret put ZATCA_KEK_CURRENT` (`1`).
   Add the same two values to `invoice-app/.env` for local work, using a different key from production.
3. **Done:** a `/workspace/business` profile page and the client form now capture the CR number, the national address and the buyer
   ID. Shared checks live in `packages/shared/src/zatca-party.ts`: format on save, plus Phase 2 readiness. The routers normalize
   Arabic digits and return `INVALID_PROFILE:field:CODE` errors, which the forms highlight.
4. **Done (sandbox):** EGS onboarding (OTP → CSR → CCSID → 6 chained compliance docs → PCSID) in
   `invoice-app/src/lib/zatca/onboarding.ts`, persisted by the `zatca` tRPC router with sealed credentials
   (`lib/zatca/egs-records.ts`), and a "Connect to ZATCA" card on `/workspace/business`. The deployment's environment comes from
   the `ZATCA_ENV` secret (`sandbox` | `simulation` | `production`; unset = feature hidden). Every plan may connect. The sandbox uses
   the documented test OTP and VAT number; simulation and production need the customer's Fatoora OTP.
   - **Production opens in stages:** a new connection to production needs the business's VAT number in the `ZATCA_PRODUCTION_VAT_NUMBERS`
     secret (separated by commas), or `all` to open it to everyone. Without the secret nobody can connect. Others see a note to write to
     support. A business already connected keeps sending and renewing whatever the list says.
   - **Renewal:** `zatca.renew` gets a new certificate with a new OTP and keeps the ICV/PIH chain. The card warns 30 days before
     expiry. A business that changes its VAT number connects a new device instead.
5. **Done (sandbox):** signing and sending. `lib/zatca/issue-stored.ts` is the one path, for the Send button, notes and the hourly job.
   - **When:** with automatic sending on (the default, a switch on the card), a saved invoice is `queued`: the invoice page sends it
     at once, the hourly job sends any left over. With it off, or when a draft is marked as issued, the invoice waits (`draft`) for
     the user to press Send. A draft never goes to ZATCA by itself.
   - **Mapping** (`invoice-mapping.ts`): standard if the client has a VAT number or other ID, else simplified. Totals must equal the saved
     ones (`checkSavedTotals`, shared). Amounts are never worked out again from saved prices, which have 2 decimals: a converted quote keeps
     its amounts. Only a halala of VAT that older code rounded differently is corrected: when a business connected to production converts a quote, or by
     the user on an unpaid, unsigned invoice (`invoices.recalculate`). Any other difference can't be sent, and the page says why.
   - **Dates:** `issue_date` is the user's and decides the VAT month. The e-invoice is issued when it is signed (`issue_date_ksa`,
     `issue_time_ksa`), because "Invoice Issue Date must be the date on which final Tax Invoice is generated" (ZATCA Detailed Guidelines v2,
     FAQ). That date is printed; an earlier user date goes out as the supply date. When the two differ, the invoice page shows both.
   - **Chain:** one compare-and-swap statement (`egs-store.ts`, `claimChain`) locks the invoice, checks the free allowance and the credit
     cap, advances `egs_units.last_icv` and stamps the invoice. A counter value is never used without its document.
   - **After signing:** a document ZATCA could not be reached for is resent as it is. One ZATCA refused is corrected and sent as a new
     document (new UUID, counter and hash; technical guideline v2, FAQ); the refused one stays in `zatca_replaced_documents`. Signed
     invoices can't be deleted (`INVOICE_LOCKED`). Every call is logged in `zatca_submissions`.
   - **Stamped copy:** cleared XML goes to R2. If R2 fails, the invoice is still cleared and the XML waits in
     `invoices.cleared_xml_pending`, from where the hourly job stores it.
   - **Held invoices** (`invoice-view.ts`): a standard invoice of a business connected to production can't be downloaded or shared until it is
     cleared: on the invoice pages, in the editor, the free invoice tool and the mobile app. A test connection never holds a real invoice, and
     neither does an unset `ZATCA_ENV`. While the connection is being looked up the buttons wait; if the lookup fails they work. The dashboard
     offers no payment reminder for a held invoice. Invoices issued before the business connected are not held.
   - **Tests are tests:** a document sent to the sandbox or simulation is labelled "Test only". Its seller details (ZATCA's example VAT
     number), QR code and date never reach the invoice or its PDF, and a test note changes no sales or VAT figure (`isIssued`), for the owner
     or the accountant.
6. **Done (sandbox):** free plan: `FREE_INVOICE_LIMIT` invoices a month may be sent, counted in the month each was first signed. An
   invoice keeps that place while refused, so it can always be corrected and no month has more than the limit. Notes take no place. An invoice stopped by the limit stays on the list with the reason. Pro has no limit.
7. **Done (sandbox):**
   - **Hourly job** (`src/server.ts`, `lib/zatca/resubmit.ts`, `sweeper.ts`): signed documents first (nearest deadline first, overdue last,
     up to 150, 50 a device), then queued ones (up to 100, 20 a business, longest-waiting first). It leaves out devices that cannot sign
     and starts nothing new after 10 minutes. Retries back off 5, 10, 20… minutes up to 2 hours and become due again 90 minutes before the
     24-hour deadline.
   - **Test notes stay tests:** an invoice tried in the sandbox or simulation can later be sent for real; a credit or debit note
     cannot, and test notes do not count against the amount that can be credited.
   - **Credit and debit notes:** whole or partial, from the invoice page. Accepted and waiting credit notes together can't exceed the
     invoice, also when a refused one is sent again.
8. **Not proven:** the sandbox gives everyone one certificate and does not check the chain, the 24 hours or duplicates. Next is
   simulation with a real taxpayer's OTP, then production.
9. Apply to ZATCA's voluntary Solution Providers Directory once the first production customers are live.

**Checks:** `bun scripts/zatca-db-check.ts` (chain and allowance) and `bun scripts/zatca-flow-check.ts` (races, refusals and storage failures
against a made-up ZATCA), both from `invoice-app/` on the dev database only.

**Before this is deployed:** apply migrations `0008_zatca_live` and `0009_zatca_cleared_xml_pending` to production, create the R2 bucket
`qaftr-zatca-xml`, and set the Worker secrets `ZATCA_KEK_V1`, `ZATCA_KEK_CURRENT` and `ZATCA_ENV`. Without `0008` and `0009` the invoice
pages fail, even with `ZATCA_ENV` unset.

## 4. Notes and risks

- **Deleting a user account** is done by hand: there is no button, the policies ask people to write to support. The database refuses it once
  the business has ever connected, even to the sandbox and with nothing sent (`egs_units_business_id_businesses_id_fk`), and deletes
  nothing. The `restrict` foreign keys do this on purpose: VAT records are kept at least 6 years from the end of the tax period (ZATCA
  Guideline for Tax Invoicing and Records, §8.3.3). Before Phase 2 ships, the account-deletion flow needs a soft delete or a retention path. That is
  auth work and needs sign-off.
- The `0000` snapshot predates `quotes`, `quote_line_items` and `invoice_events`, which were created with `db:push`. `0002` therefore
  creates them only if missing. Apply `0002` to a Neon branch of production before production itself. The production endpoint is
  not in the Neon org connected to this session.

## Appendix: UAE Accredited Service Provider requirements (for reference, not pursued)

The source is **Ministerial Decision No. 64 of 2025**, which I read in full from the MoF PDF:
<https://mof.gov.ae/wp-content/uploads/2025/03/Ministerial_Decision_Eligibility_and_Accreditation_procedure_for_SPs_EN.pdf>.
The MoF ASP list page now cites **Ministerial Decision No. 168 of 2026**, which appears to replace it and drop the separate pre-approval
stage. I could not read 168's text. The MoF service page (<https://mof.gov.ae/en/services/accreditation-of-einvoicing-service-providers/>)
lists the same criteria and documents, so treat the list below as current, but **re-check it against Decision 168 before applying**.

**Who may provide e-invoicing in the UAE.** Art. 3: only an accredited provider. A business cannot plug straight into the FTA. It must
send invoices through an ASP over Peppol.

### Eligibility (Art. 5–11)

| # | Requirement | Qaftr today | Effort |
|---|---|---|---|
| 1 | **Active Peppol-certified Service Provider**, passed the OpenPeppol conformance tests | No | OpenPeppol membership as an Access Point. Sign-up EUR 1,050–2,950, then EUR 1,850–5,500 a year, plus a one-off EUR 1,500 certification fee (<https://peppol.org/join/fees/>). Sign the Service Provider Agreement and pass the testbed. |
| 2 | **At least 2 years operating and managing an e-invoicing system**, with documents | No | Time. The Saudi ZATCA Phase 2 production history may count; confirm with the MoF. |
| 3 | A **UAE-incorporated company**, or a foreign company licensed to do business in the UAE | Check | UAE trade licence (mainland or free zone). |
| 4 | **Paid-up capital of AED 50,000 or more** | Check | Shown on the licence. |
| 5 | **Audited financial statements** for the last financial year (or within 6 months of year end) | Check | Auditor. |
| 6 | **ISO 22301** (business continuity); may follow within 3 months of year end | No | Certification body, typically 3–6 months. |
| 7 | **ISO/IEC 27001** for the product | No | Typically 6–12 months; Vanta/Drata-style tooling helps. |
| 8 | MFA, encryption in transit and at rest, regular security monitoring | Partly | MFA on accounts, KMS-style key management, logging and alerts. |
| 9 | Meet customers' **hosting, data residency** and national cloud policy rules | Check | May require a UAE region for some customers. |
| 10 | **Corporate Tax registration** (plus VAT where mandatory) | Check | EmaraTax. |
| 11 | **Insurance** from a UAE insurer: professional indemnity AED 2.5M, crime AED 5M, cyber fraud AED 5M | No | Broker quote. |
| 12 | **Self-declaration**, including **100 free e-invoice exchanges a year per customer** | — | Pricing must allow for this. |

### Process (Art. 12–16)

1. Apply on the MoF portal: Services → "Accreditation of E-Invoicing Service Providers", sign in with **UAE Pass**, upload the 15 listed
   documents. There is **no fee**. The MoF decides within **90 business days**, or asks for more information and then decides within 30.
2. Testing: OpenPeppol interoperability (PINT AE send and receive) and **end-user verification** against the FTA.
3. Production readiness: a **production Peppol PKI certificate** from OpenPeppol, the **EmaraTax end-user verification API** from the FTA,
   and trial runs that onboard end users and exchange invoices on production.
4. Final tests: tax data reporting to the FTA, the OpenPeppol test services, and a production trial run with the FTA. If those pass,
   accreditation is granted and the provider is published on the MoF list.
5. **Valid 2 years** (Art. 16.3). Apply to renew **at least 70 business days before expiry**, with current insurance and ISO 27001.
