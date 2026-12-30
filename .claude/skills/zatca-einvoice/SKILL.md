---
name: zatca-einvoice
description: ZATCA Phase 2 e-invoicing in Qaftr - onboarding (CSR, OTP, CSID), UBL invoice XML, hashing and the ICV/PIH chain, XAdES signing, QR tags, reporting, clearance, credit and debit notes, retries and ZATCA error codes. Use for any change or bug in packages/shared/src/zatca-phase2, invoice-app/src/lib/zatca, the zatca tRPC router, or when a ZATCA API call is rejected.
---

# ZATCA e-invoicing

From `docs/ZATCA_DEVELOPER_PORTAL_RESEARCH_2026-11-09.md` and the code. Read that doc for links, sources and full detail. `docs/PHASE_C_PLAN_2026-11-13.md` has the current status.

## Where the code is

| Job | File |
| --- | --- |
| Build, hash, sign and validate XML; QR; CSR; API client | `packages/shared/src/zatca-phase2/` |
| Seller and buyer checks | `packages/shared/src/zatca-party.ts` |
| Connect a business to ZATCA | `invoice-app/src/lib/zatca/onboarding.ts`, `egs-records.ts` |
| Turn a saved invoice into a ZATCA document | `invoice-app/src/lib/zatca/invoice-mapping.ts` |
| Sign, store and send | `invoice-app/src/lib/zatca/issue.ts`, `egs-store.ts`, `xml-store.ts` |
| Retries | `invoice-app/src/lib/zatca/sweeper.ts`, `resubmit.ts` |
| Encrypt keys and tokens | `invoice-app/src/lib/zatca/credential-crypto.ts` |

## Terms
- **EGS unit:** one invoicing device or system. It has one key, one certificate chain and one invoice counter, and belongs to one VAT number. Never share one between taxpayers.
- **CSID:** the certificate token ZATCA issues. First a compliance one, then a production one.
- **ICV:** the invoice counter, which goes up by one per document. **PIH:** the hash of the previous document. Credit and debit notes use the same chain.
- **Standard** invoices (B2B) are *cleared* before the customer gets them. **Simplified** invoices (B2C) are *reported* within 24 hours.

## Environments

Base: `https://gw-fatoora.zatca.gov.sa/e-invoicing/`. The paths are the same in all three.

| `ZATCA_ENV` | Path | OTP | CSR template name |
| --- | --- | --- | --- |
| `sandbox` | `developer-portal` | fixed test value, in the research doc | `TSTZATCA-Code-Signing` |
| `simulation` | `simulation` | from the taxpayer's Fatoora simulation portal | `PREZATCA-Code-Signing` |
| `production` | `core` | from the taxpayer's Fatoora portal, short-lived | `ZATCA-Code-Signing` |

Unset means the feature is off. Only the taxpayer can create a real OTP.

## Onboarding
1. Create a secp256k1 key and a CSR.
2. `POST /compliance` with the `OTP` header returns the compliance CSID.
3. `POST /compliance/invoices` for each document type in the CSR. Flags `1100` mean six: standard and simplified, each as invoice (388), credit note (381) and debit note (383).
4. `POST /production/csids` returns the production CSID.
5. Before it expires, renewal needs a new CSR and a new OTP. Check the Phase C plan for whether this is built.

## Signing: details that break
- **Invoice hash:** remove `ext:UBLExtensions`, `cac:Signature` and the QR `AdditionalDocumentReference`, then C14N 1.1, SHA-256, base64.
- **First PIH** is `base64(hex(sha256("0")))`. Use the `FIRST_INVOICE_PIH` constant.
- **Certificate and SignedProperties digests** are base64 of the *hex* string, not of the raw bytes.
- **SignedProperties** must be serialized ZATCA's way: `xmlns:xades` on the element, `xmlns:ds` on each `ds:` child, and a self-closing `<ds:DigestMethod/>`. Strict C14N output is rejected with `signed-properties-hashing`.
- **Issuer name** is written in reverse RDN order, and the serial number in decimal.
- **QR** is base64 TLV, at most 700 characters. Tags: 1 seller, 2 VAT number, 3 time, 4 total with VAT, 5 VAT, 6 invoice hash, 7 signature, 8 public key, 9 ZATCA's signature on the certificate (simplified only).
- Workers' WebCrypto has no secp256k1. Use the `@noble` packages already in `packages/shared`.

## Sending

| | Simplified | Standard |
| --- | --- | --- |
| Endpoint | `POST /invoices/reporting/single` | `POST /invoices/clearance/single` |
| `Clearance-Status` header | `0` | `1` |
| Give the customer | our signed invoice, straight away | ZATCA's returned `clearedInvoice`, only after clearance |

Always send `Accept-Version: V2`.

| Response | Meaning |
| --- | --- |
| 200 | Accepted |
| 202 | Accepted with warnings |
| 303 | Clearance is switched off: report the standard invoice instead |
| 400 | Rejected: read `validationResults.errorMessages` |
| 401 | Wrong credentials |
| 406 | `Accept-Version` missing or wrong |
| 5xx or timeout | Keep the invoice pending and resend the same XML |

## Rules for changes
1. Never re-sign an invoice that holds a place in the chain. Retries resend the XML stored in R2.
2. Advance the counter only through the compare-and-swap in `egs-store.ts`. Two invoices signed with the same PIH break the chain.
3. Never delete or edit a signed invoice. Issue a credit or debit note with a reason and a reference to the original.
4. Never log or return a private key, token or secret.
5. Invoice dates and times are in Riyadh time.

## Checking a change
1. `bun run shared:test` from the root, and `bun run test` in `invoice-app/`. Add a test for the case you changed.
2. After changing XML, hashing, signing or QR code, run the official SDK check in `packages/shared`: `bun run zatca:sdk-check`. It needs `ZATCA_SDK_DIR` and `JAVA11_HOME` (JDK 11 to 14).
3. The sandbox accepted a tampered invoice and a signature from the wrong key, so a sandbox pass alone is not enough. If you couldn't run the SDK check, say so.

Never run the SDK's `install.bat`: it wipes the user's PATH. Don't commit the SDK; its licence doesn't allow redistribution.

## Common rejections

| Code | Look at |
| --- | --- |
| `signed-properties-hashing` | SignedProperties serialization, above |
| `invoiceHash_QRCODE_INVALID` | The hash in the request, XML or QR tag 6 doesn't match |
| `QRCODE_INVALID` | TLV encoding, tag order or length |
| `Missing-OTP`, `Invalid-OTP` | OTP header, or an expired OTP |
| `BR-KSA-…`, `BR-…` | A business rule: look up the ID in ZATCA's XML Implementation Standard |
