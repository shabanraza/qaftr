import QRCode from "qrcode";
import { documentFontFaceCss } from "#/lib/fonts/document-fonts";
import {
  computeLineVat,
  encodeZatcaQr,
  getSaudiInvoiceTitle,
  normalizeSaudiVatNumber,
  supplyDateToShow,
} from "@zatca/shared";
import { amountInArabicWords, amountInEnglishWords } from "@zatca/shared";
import type { ComputedInvoiceTotals, InstantInvoiceDraft, SaudiInvoiceType } from "@zatca/shared";
import { getInstantInvoiceCopy } from "#/lib/instant-invoice/copy";
import { todayInSaudi, toArabicIndic } from "#/lib/sa/format";
import { formatIban } from "#/lib/workspace/iban";
import { getPartyCopy } from "#/lib/zatca/party-copy";
import type { MarketingLang } from "#/lib/marketing/lang";
import { htmlToPdfBlob } from "#/lib/invoice/pdf-render";

export interface InvoiceForPdf {
  /** Missing on saved invoices (the DB has no type column): simplified. */
  invoiceType?: SaudiInvoiceType;
  /** Phase 2 QR (TLV base64) from the signed or ZATCA-cleared XML; replaces the Phase 1 QR. */
  zatcaQr?: string | null;
  /** Credit/debit notes: printed title, CN-/DN- number and the invoice they correct. */
  documentKind?: "invoice" | "credit-note" | "debit-note";
  referenceNumber?: string | null;
  /** Credit/debit notes: why it was issued (required on the printed note). */
  reason?: string | null;
  seqNumber: number;
  issueDate: Date | string;
  /** Supply date (YYYY-MM-DD), printed only when it differs from the issue date. */
  supplyDate?: string | null;
  dueDate?: Date | string | null;
  /** The customer's purchase order number. */
  poNumber?: string | null;
  /** Where to pay; printed on invoices, not on credit notes. */
  bank?: { name: string | null; iban: string } | null;
  subtotal: string;
  vatAmount: string;
  total: string;
  currency: string;
  notes: string | null;
  business: {
    nameAr: string;
    nameEn: string | null;
    vatNumber: string | null;
    crNumber?: string | null;
    address: string | null;
    logoUrl?: string | null;
  } | null;
  client: {
    name: string;
    vatNumber: string | null;
    address?: string | null;
    /** Printed when the buyer has no VAT number. */
    idScheme?: string | null;
    idValue?: string | null;
    email: string | null;
    phone: string | null;
  } | null;
  lineItems: {
    description: string;
    qty: string;
    unitPrice: string;
    lineTotal: string;
  }[];
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** «ر.س» on Arabic Saudi invoices, the ISO code (SAR) in English. */
export function displayCurrency(currency: string, lang: MarketingLang): string {
  return lang === "ar" && currency === "SAR" ? "ر.س" : currency;
}

function fmt(value: string | number, lang: MarketingLang, currency = "SAR") {
  const n = typeof value === "string" ? parseFloat(value) : value;
  const locale = lang === "en" ? "en-SA" : "ar-SA";
  return `${n.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;
}

/** Numerals for the invoice language: ZATCA accepts both forms on Arabic invoices. */
function digits(text: string, lang: MarketingLang) {
  return lang === "ar" ? text.replace(/[0-9]/g, (d) => toArabicIndic(d)) : text;
}

/** YYYY-MM-DD as day/month/year, the order ZATCA asks for when dates are numbers. */
function fmtDay(day: string, lang: MarketingLang) {
  return digits(day.split("-").reverse().join("/"), lang);
}

function fmtDate(date: Date | string, lang: MarketingLang) {
  return fmtDay(todayInSaudi(new Date(date)), lang);
}

/** Riyadh time (UTC+3 all year), wherever the invoice is opened. */
function fmtTime(date: Date | string, lang: MarketingLang) {
  return digits(new Date(new Date(date).getTime() + 3 * 3_600_000).toISOString().slice(11, 16), lang);
}

function formatZatcaAmount(value: string) {
  const n = parseFloat(value);
  return Number.isNaN(n) ? "0.00" : n.toFixed(2);
}

function padNum(n: number) {
  return String(n).padStart(3, "0");
}

function ltrValue(value: string): string {
  return `<span dir="ltr" class="ltr-value">${escapeHtml(value)}</span>`;
}

function autoDirectionText(value: string): string {
  return `<span dir="auto">${escapeHtml(value)}</span>`;
}

const NOTE_TITLES = {
  "credit-note": { en: "Credit Note", ar: "إشعار دائن" },
  "debit-note": { en: "Debit Note", ar: "إشعار مدين" },
} as const;

function docNumber(invoice: Pick<InvoiceForPdf, "documentKind" | "seqNumber">): string {
  const prefix = invoice.documentKind === "credit-note" ? "CN" : invoice.documentKind === "debit-note" ? "DN" : "INV";
  return `${prefix}-${padNum(invoice.seqNumber)}`;
}

export function pdfDocumentTitle(invoice: Pick<InvoiceForPdf, "invoiceType" | "seqNumber" | "documentKind">): string {
  const kind = invoice.documentKind;
  const title = kind && kind !== "invoice" ? NOTE_TITLES[kind].en : getSaudiInvoiceTitle(invoice.invoiceType ?? "simplified").en;
  return `${title} ${docNumber(invoice)}`;
}

/** Every label is printed in both languages: Arabic is required, English is the translation. */
export const LABELS = {
  invoiceNum: { ar: "رقم الفاتورة", en: "Invoice no." },
  noteNum: { ar: "رقم الإشعار", en: "Note no." },
  issueDate: { ar: "تاريخ الإصدار", en: "Issue date" },
  supplyDate: { ar: "تاريخ التوريد", en: "Supply date" },
  dueDate: { ar: "تاريخ الاستحقاق", en: "Due date" },
  poNumber: { ar: "رقم أمر الشراء", en: "PO number" },
  forInvoice: { ar: "للفاتورة", en: "For invoice" },
  reason: { ar: "سبب الإصدار", en: "Reason" },
  seller: { ar: "البائع", en: "Seller" },
  buyer: { ar: "المشتري", en: "Buyer" },
  vatNumber: { ar: "الرقم الضريبي", en: "VAT number" },
  crNumber: { ar: "السجل التجاري", en: "Commercial registration" },
  desc: { ar: "الوصف", en: "Description" },
  qty: { ar: "الكمية", en: "Qty" },
  unitPrice: { ar: "سعر الوحدة", en: "Unit price" },
  unitPriceNet: { ar: "سعر الوحدة غير شامل الضريبة", en: "Unit price excl. VAT" },
  lineNet: { ar: "غير شامل الضريبة", en: "Excl. VAT" },
  vatRate: { ar: "نسبة الضريبة", en: "VAT rate" },
  vatAmount: { ar: "مبلغ الضريبة", en: "VAT amount" },
  subtotal: { ar: "الإجمالي غير شامل الضريبة", en: "Total excl. VAT" },
  vat: { ar: "ضريبة القيمة المضافة", en: "VAT" },
  grandTotal: { ar: "الإجمالي شامل الضريبة", en: "Total incl. VAT" },
  bank: { ar: "البنك", en: "Bank" },
  iban: { ar: "رقم الآيبان", en: "IBAN" },
  notes: { ar: "ملاحظات", en: "Notes" },
} as const;
export type LabelKey = keyof typeof LABELS;

export async function buildInvoiceHtml(
  invoice: InvoiceForPdf,
  lang: MarketingLang = "ar",
  options?: { strictQr?: boolean; includeQr?: boolean; compact?: boolean; forPdf?: boolean },
): Promise<string> {
  const other: MarketingLang = lang === "ar" ? "en" : "ar";
  const dirOf = (l: MarketingLang) => (l === "ar" ? "rtl" : "ltr");
  const dir = dirOf(lang);
  const [start, end] = lang === "ar" ? ["right", "left"] : ["left", "right"];
  const label = (key: LabelKey, suffix = "") =>
    `<span class="l1">${LABELS[key][lang]}${suffix}</span> <span class="l2" lang="${other}" dir="${dirOf(other)}">${LABELS[key][other]}</span>`;
  const locale = lang === "en" ? "en-SA" : "ar-SA";
  const currency = displayCurrency(invoice.currency, lang);
  const strictQr = options?.strictQr ?? false;
  const includeQr = options?.includeQr ?? true;
  const compact = options?.compact ?? false;
  const forPdf = options?.forPdf ?? false;
  const bodyPadding = compact ? "20px 14px" : forPdf ? "32px 36px" : "40px";
  const bodyFontSize = compact ? "13px" : "14px";
  // Spaced capitals suit Latin labels only: letter-spacing breaks joined Arabic glyphs.
  const latinCaps = (spacing: string) =>
    lang === "ar" ? "" : `text-transform: uppercase; letter-spacing: ${spacing};`;
  const fontImport = forPdf
    ? ""
    : documentFontFaceCss([400, 500, 600, 700]);
  const fontFamily = forPdf
    ? "'Arial', 'Helvetica Neue', 'Segoe UI', sans-serif"
    : "'IBM Plex Sans Arabic', 'Arial', sans-serif";

  let qrImg = "";
  if (includeQr && invoice.zatcaQr) {
    try {
      qrImg = await QRCode.toDataURL(invoice.zatcaQr, { margin: 1, width: 140 });
    } catch {
      if (strictQr) throw new Error("QR_GENERATION_FAILED");
    }
  } else if (includeQr && invoice.business?.vatNumber) {
    try {
      const tlvBase64 = encodeZatcaQr({
        sellerName: invoice.business.nameAr,
        vatNumber: invoice.business.vatNumber,
        timestamp: new Date(invoice.issueDate).toISOString(),
        invoiceTotal: formatZatcaAmount(invoice.total),
        vatTotal: formatZatcaAmount(invoice.vatAmount),
      });
      qrImg = await QRCode.toDataURL(tlvBase64, { margin: 1, width: 140 });
    } catch {
      if (strictQr) throw new Error("QR_GENERATION_FAILED");
    }
  }

  const invoiceNum = docNumber(invoice);
  const noteKind = invoice.documentKind && invoice.documentKind !== "invoice" ? invoice.documentKind : null;
  const isCredit = noteKind === "credit-note";
  const title = noteKind ? NOTE_TITLES[noteKind] : getSaudiInvoiceTitle(invoice.invoiceType ?? "simplified");
  const business = invoice.business;
  const names = [business?.nameAr || business?.nameEn || "", business?.nameAr ? business.nameEn : null].filter(Boolean) as string[];
  if (lang === "en") names.reverse();
  const businessLogo = business?.logoUrl ?? "";
  const supplyDay = supplyDateToShow(invoice.supplyDate ?? undefined, new Date(invoice.issueDate));

  const cell = (key: LabelKey, value: string, strong = false) =>
    `<div class="meta-cell"><div class="label">${label(key)}</div><div class="meta-value${strong ? " bold" : ""}">${value}</div></div>`;
  const metaHtml = [
    cell(noteKind ? "noteNum" : "invoiceNum", ltrValue(invoiceNum), true),
    cell("issueDate", ltrValue(`${fmtDate(invoice.issueDate, lang)} ${fmtTime(invoice.issueDate, lang)}`)),
    supplyDay ? cell("supplyDate", ltrValue(fmtDay(supplyDay, lang))) : "",
    invoice.dueDate && !isCredit ? cell("dueDate", ltrValue(fmtDate(invoice.dueDate, lang))) : "",
    invoice.poNumber ? cell("poNumber", ltrValue(invoice.poNumber)) : "",
    noteKind && invoice.referenceNumber ? cell("forInvoice", ltrValue(invoice.referenceNumber)) : "",
    noteKind && invoice.reason ? cell("reason", autoDirectionText(invoice.reason)) : "",
  ].join("");

  const detail = (labelHtml: string, value: string | null | undefined) =>
    value ? `<div class="party-detail">${labelHtml}: ${ltrValue(value)}</div>` : "";
  const address = (value: string | null | undefined) =>
    value ? `<div class="party-detail" dir="auto">${escapeHtml(value)}</div>` : "";
  const buyer = invoice.client;
  const scheme = buyer?.idScheme || "OTH";
  const buyerId =
    buyer && !buyer.vatNumber && buyer.idValue
      ? detail(
          `<span class="l1">${getPartyCopy(lang).idSchemes[scheme] ?? scheme}</span> <span class="l2" dir="${dirOf(other)}">${getPartyCopy(other).idSchemes[scheme] ?? scheme}</span>`,
          buyer.idValue,
        )
      : "";
  const partiesHtml = `
  <div class="party">
    <div class="party-label">${label("seller")}</div>
    ${names.map((name, i) => `<div class="${i ? "party-detail" : "party-name"}">${autoDirectionText(name)}</div>`).join("")}
    ${detail(label("vatNumber"), business?.vatNumber)}
    ${detail(label("crNumber"), business?.crNumber)}
    ${address(business?.address)}
  </div>
  ${
    buyer
      ? `<div class="party">
    <div class="party-label">${label("buyer")}</div>
    <div class="party-name">${autoDirectionText(buyer.name)}</div>
    ${detail(label("vatNumber"), buyer.vatNumber)}
    ${buyerId}
    ${address(buyer.address)}
  </div>`
      : ""
  }`;

  // Tax invoice: net, VAT rate, VAT amount and total incl. VAT per line.
  // Simplified invoice: only the line total incl. VAT is required.
  const perLineVat = invoice.invoiceType === "standard";
  const lineVat = computeLineVat(invoice.lineItems);
  const ratePct = (rate: string) => (lang === "ar" ? `${toArabicIndic(rate)}٪` : `${rate}%`);
  const lineItemsHtml = invoice.lineItems
    .map((item, index) => {
      const vat = lineVat[index];
      return `
    <tr>
      <td class="desc">${autoDirectionText(item.description)}</td>
      <td class="num">${parseFloat(item.qty).toLocaleString(locale)}</td>
      <td class="num">${fmt(item.unitPrice, lang, "").trim()}</td>
      ${
        perLineVat && vat
          ? `<td class="num">${fmt(item.lineTotal, lang, "").trim()}</td>
      <td class="num line-rate">${ratePct(vat.vatRate)}</td>
      <td class="num line-vat">${fmt(vat.vatAmount, lang, "").trim()}</td>`
          : ""
      }
      <td class="num bold line-incl">${fmt(vat?.totalWithVat ?? item.lineTotal, lang, "").trim()}</td>
    </tr>`;
    })
    .join("");

  const words =
    invoice.currency === "SAR"
      ? { ar: amountInArabicWords(invoice.total, "SAR"), en: amountInEnglishWords(invoice.total, "SAR") }
      : null;
  const wordsHtml = words?.[lang]
    ? `<div class="words" data-block>${[lang, other].map((l) => `<div dir="${dirOf(l)}" class="${l === lang ? "bold" : ""}">${words[l] ?? ""}</div>`).join("")}</div>`
    : "";
  const bankHtml =
    invoice.bank?.iban && !isCredit
      ? `<div class="meta bank" data-block>${invoice.bank.name ? cell("bank", autoDirectionText(invoice.bank.name)) : ""}${cell("iban", ltrValue(formatIban(invoice.bank.iban)))}</div>`
      : "";
  const notesHtml = invoice.notes
    ? `<div class="notes-section" data-block><div class="label">${label("notes")}</div><div class="notes-text" dir="auto">${escapeHtml(invoice.notes)}</div></div>`
    : "";
  const totalRow = (key: LabelKey, value: string, suffix = "", grand = false) =>
    `<div class="totals-row${grand ? " grand" : ""}"><span class="totals-label">${label(key, suffix)}</span><span class="totals-value">${fmt(value, lang, currency)}</span></div>`;

  return `<!DOCTYPE html>
<html lang="${lang}" dir="${dir}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(title[lang])} ${invoiceNum}</title>
<style>
  ${fontImport}

  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: ${fontFamily};
    direction: ${dir};
    text-align: ${start};
    color: #0D1F19;
    background: #fff;
    padding: ${bodyPadding};
    font-size: ${bodyFontSize};
    line-height: 1.6;
  }

  .l2 { font-weight: 400; opacity: 0.95; font-size: 0.9em; unicode-bidi: isolate; }
  .label { font-size: 11px; color: #4D6B5F; }

  .header {
    display: flex; justify-content: space-between; align-items: flex-start; gap: 24px;
    border-bottom: 2px solid #0A3D2E; padding-bottom: 16px; margin-bottom: 16px;
  }
  .brand-logo { max-width: 96px; max-height: 64px; object-fit: contain; margin-bottom: 6px; }
  .brand { font-size: 20px; font-weight: 700; color: #0A3D2E; line-height: 1.4; }
  .brand-sub { font-size: 13px; color: #4D6B5F; }
  .doc-title { font-size: 22px; font-weight: 700; color: #0A3D2E; line-height: 1.4; }
  .doc-subtitle { font-size: 16px; font-weight: 600; color: #0A3D2E; }
  .invoice-meta { text-align: ${end}; }

  .meta { display: flex; flex-wrap: wrap; gap: 12px 28px; margin-bottom: 18px; }
  .meta-value { font-size: 13px; color: #0D1F19; }

  .parties { display: flex; justify-content: space-between; margin-bottom: 18px; gap: 16px; }
  .party { flex: 1; min-width: 0; border: 1px solid #D5DEDA; border-radius: 4px; padding: 10px 12px; overflow-wrap: anywhere; }
  .party-label { font-size: 11px; font-weight: 600; color: #4D6B5F; ${latinCaps("0.5px")} margin-bottom: 4px; }
  .party-label .l2 { text-transform: none; letter-spacing: 0; }
  .party-name { font-size: 15px; font-weight: 700; color: #0D1F19; }
  .party-detail { font-size: 12px; color: #33493F; margin-top: 2px; }

  .table-scroll { overflow-x: auto; margin-bottom: 20px; }
  table { width: 100%; border-collapse: collapse; }
  ${
    compact && perLineVat
      ? "thead th, tbody td { padding: 8px 6px; font-size: 11px; } .table-scroll table { min-width: 540px; } .scroll-hint { font-size: 11px; color: #4D6B5F; margin-bottom: 4px; }"
      : ""
  }
  thead tr { background: #0A3D2E; }
  thead th {
    color: #fff; padding: 8px 10px; font-size: 11px; font-weight: 600; line-height: 1.4; vertical-align: bottom; text-align: ${start};
  }
  thead th .l1, thead th .l2 { display: block; }
  thead th.num-col { text-align: ${end}; }
  tbody tr:nth-child(even) { background: #F4F6F5; }
  tbody td { padding: 8px 10px; font-size: 13px; border-bottom: 1px solid #E8EDEB; vertical-align: top; }
  .desc { max-width: 260px; text-align: ${start}; }
  .num {
    text-align: ${end};
    direction: ltr;
    unicode-bidi: isolate;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .bold { font-weight: 700; }
  .ltr-value { unicode-bidi: isolate; }
  .footer-url { direction: ltr; unicode-bidi: isolate; display: inline-block; }

  .totals { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 8px; }
  .totals-table { width: 380px; max-width: 100%; }
  .totals-row { display: flex; justify-content: space-between; gap: 12px; padding: 5px 0; font-size: 13px; }
  .totals-row.grand {
    border-top: 2px solid #0A3D2E;
    padding-top: 10px; margin-top: 4px;
    font-size: 15px; font-weight: 700; color: #0A3D2E;
  }
  .totals-label { color: #4D6B5F; }
  .totals-row.grand .totals-label { color: #0A3D2E; }
  .totals-value { white-space: nowrap; font-variant-numeric: tabular-nums; }

  .qr-block { text-align: center; }
  .words { margin-top: 14px; padding: 8px 12px; background: #F4F6F5; border-radius: 4px; font-size: 12px; }
  .bank { margin: 14px 0 0; }

  .notes-section { margin-top: 14px; font-size: 12px; }
  .notes-text { white-space: pre-line; }
  .footer {
    margin-top: 24px; padding: 10px 0 12px; border-top: 1px solid #E8EDEB;
    text-align: center; font-size: 10px; color: #4D6B5F;
  }
</style>
</head>
<body>

<div class="header" data-block>
  <div class="brand-block">
    ${businessLogo ? `<img class="brand-logo" src="${escapeHtml(businessLogo)}" alt="" />` : ""}
    ${names.map((name, i) => `<div class="${i ? "brand-sub" : "brand"}">${autoDirectionText(name)}</div>`).join("")}
  </div>
  <div class="invoice-meta">
    <div class="doc-title">${title[lang]}</div>
    <div class="doc-subtitle" lang="${other}" dir="${dirOf(other)}" style="text-align:${end}">${title[other]}</div>
  </div>
</div>

<div class="meta" data-block>${metaHtml}</div>

<div class="parties" data-block>${partiesHtml}</div>

${compact && perLineVat ? `<div class="scroll-hint" aria-hidden="true">${getInstantInvoiceCopy(lang).pdf.scrollHint}</div>` : ""}
<div class="table-scroll">
<table>
  <thead>
    <tr>
      <th>${label("desc")}</th>
      <th class="num-col">${label("qty")}</th>
      <th class="num-col">${label(perLineVat ? "unitPrice" : "unitPriceNet", ` (${currency})`)}</th>
      ${
        perLineVat
          ? `<th class="num-col">${label("lineNet", ` (${currency})`)}</th>
      <th class="num-col">${label("vatRate")}</th>
      <th class="num-col">${label("vatAmount", ` (${currency})`)}</th>`
          : ""
      }
      <th class="num-col">${label("grandTotal", ` (${currency})`)}</th>
    </tr>
  </thead>
  <tbody>
    ${lineItemsHtml}
  </tbody>
</table>
</div>

<div class="totals" data-block>
  ${qrImg ? `<div class="qr-block"><img src="${qrImg}" width="140" height="140" alt="ZATCA QR" style="min-width:76px;min-height:76px" /></div>` : "<div></div>"}
  <div class="totals-table">
    ${totalRow("subtotal", invoice.subtotal)}
    ${totalRow("vat", invoice.vatAmount, ` ${ratePct("15")}`)}
    ${totalRow("grandTotal", invoice.total, "", true)}
  </div>
</div>

${wordsHtml}
${bankHtml}
${notesHtml}

<div class="footer" data-block>أُنشئت عبر قافتر · Created with Qaftr · <span class="footer-url">qaftr.com</span></div>

</body>
</html>`;
}

export function draftToPdfInvoice(
  draft: InstantInvoiceDraft,
  totals: ComputedInvoiceTotals,
  seqNumber = 1,
  issueDate = new Date(),
): InvoiceForPdf {
  const clientName = draft.clientName.trim();
  const clientVat = normalizeSaudiVatNumber(draft.clientVat);
  const clientAddress = (draft.clientAddress ?? "").trim();
  return {
    invoiceType: draft.invoiceType ?? "simplified",
    seqNumber,
    issueDate,
    supplyDate: supplyDateToShow(draft.supplyDate, issueDate),
    subtotal: totals.subtotal,
    vatAmount: totals.vatAmount,
    total: totals.total,
    currency: "SAR",
    notes: draft.notes.trim() || null,
    business: {
      nameAr: draft.sellerName.trim(),
      nameEn: null,
      vatNumber: normalizeSaudiVatNumber(draft.sellerVat),
      address: draft.sellerAddress.trim() || null,
      logoUrl: null,
    },
    client:
      clientName || clientVat || clientAddress
        ? {
            name: clientName,
            vatNumber: clientVat || null,
            address: clientAddress || null,
            email: null,
            phone: null,
          }
        : null,
    lineItems: totals.lineItems.map((item) => ({
      description: item.description,
      qty: item.qty,
      unitPrice: item.unitPrice,
      lineTotal: item.lineTotal,
    })),
  };
}

export async function exportInvoicePdfBlob(
  invoice: InvoiceForPdf,
  lang: MarketingLang = "ar",
): Promise<Blob> {
  const html = await buildInvoiceHtml(invoice, lang, { strictQr: true, forPdf: true });
  return htmlToPdfBlob(html, { title: pdfDocumentTitle(invoice), splitRows: true });
}

export async function downloadInvoicePdf(
  invoice: InvoiceForPdf,
  lang: MarketingLang = "ar",
): Promise<void> {
  const blob = await exportInvoicePdfBlob(invoice, lang);
  const filename = `qaftr-invoice-${String(invoice.seqNumber).padStart(3, "0")}.pdf`;
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  window.setTimeout(() => {
    link.remove();
    URL.revokeObjectURL(url);
  }, 2000);
}

export function openWhatsAppShare(
  invoice: InvoiceForPdf,
  lang: MarketingLang = "ar",
): void {
  const num = `INV-${String(invoice.seqNumber).padStart(3, "0")}`;
  const locale = lang === "en" ? "en-SA" : "ar-SA";
  const total = `${parseFloat(invoice.total).toLocaleString(locale, { minimumFractionDigits: 2 })} ${displayCurrency(invoice.currency, lang)}`;
  const title = getSaudiInvoiceTitle(invoice.invoiceType ?? "simplified");
  const message =
    lang === "en"
      ? `${title.en} — ${num}\nTotal incl. VAT: ${total}\n— Created with Qaftr qaftr.com`
      : `${title.ar} — ${num}\nالإجمالي شامل الضريبة: ${total}\n— أُنشئت عبر قافتر qaftr.com`;
  window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
}
