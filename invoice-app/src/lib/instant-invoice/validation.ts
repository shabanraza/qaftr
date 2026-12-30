import {
  draftInvoiceType,
  validateInstantInvoiceDraft,
  type InstantInvoiceDraft,
  type InstantInvoiceFieldErrors,
} from "@zatca/shared";
import type { MarketingLang } from "#/lib/marketing/lang";
import { isAmount } from "#/lib/workspace/number-input";
import { fieldError } from "#/lib/instant-invoice/copy";

/**
 * The shared rules, plus amounts that would be read differently from how they
 * were typed ("12,50" as 1250) or are below zero.
 */
export function validateSheet(draft: InstantInvoiceDraft): InstantInvoiceFieldErrors {
  const validation = validateInstantInvoiceDraft(draft);
  const { lineItems, ...errors }: InstantInvoiceFieldErrors = validation.ok ? {} : validation.errors;
  let lineError = false;
  draft.lineItems.forEach((item, i) => {
    for (const key of ["qty", "unitPrice"] as const) {
      if (item[key].trim() && !isAmount(item[key])) errors[`lineItems.${i}.${key}`] = "LINE_AMOUNT_INVALID";
      if (errors[`lineItems.${i}.${key}`]) lineError = true;
    }
  });
  return lineItems && !lineError ? { ...errors, lineItems } : errors;
}

export function isDraftReady(draft: InstantInvoiceDraft): boolean {
  return Object.keys(validateSheet(draft)).length === 0;
}

export function mapValidationErrors(
  lang: MarketingLang,
  errors: InstantInvoiceFieldErrors,
): Record<string, string> {
  const mapped: Record<string, string> = {};
  for (const [key, code] of Object.entries(errors)) {
    if (code) mapped[key] = fieldError(lang, code) ?? code;
  }
  return mapped;
}

const FIELD_ANCHORS: Record<string, string> = {
  sellerName: "seller-name",
  sellerVat: "seller-vat",
  sellerAddress: "seller-address",
  clientName: "client-name",
  clientAddress: "client-address",
  clientVat: "client-vat",
  lineItems: "invoice-line-0-desc",
  supplyDate: "supply-date",
};

const LINE_ANCHORS: Record<string, string> = { description: "desc", qty: "qty", unitPrice: "price" };

/** The id of the input an error or missing field belongs to. */
export function fieldAnchor(key: string): string | undefined {
  const line = /^lineItems\.(\d+)\.(\w+)$/.exec(key);
  return line ? `invoice-line-${line[1]}-${LINE_ANCHORS[line[2]!]}` : FIELD_ANCHORS[key];
}

/**
 * The draft as it prints. The consumer invoice shows no buyer VAT number,
 * buyer address or due date, so values typed before switching stay out of it.
 */
export function printedDraft(draft: InstantInvoiceDraft): InstantInvoiceDraft {
  if (draftInvoiceType(draft) === "standard") return draft;
  return { ...draft, clientVat: "", clientAddress: "", dueDate: "" };
}

/**
 * For totals on screen: a priced line counts before it has a description, so
 * the total moves with the price. Download still asks for the description.
 */
export function pricedDraft(draft: InstantInvoiceDraft): InstantInvoiceDraft {
  return { ...draft, lineItems: draft.lineItems.map((item) => ({ ...item, description: item.description.trim() || "-" })) };
}

export function focusField(anchor: string) {
  const el = document.getElementById(anchor);
  if (!el) return false;
  el.scrollIntoView?.({ behavior: "smooth", block: "center" });
  el.focus({ preventScroll: true });
  return true;
}

export function scrollToFirstValidationError(errors: InstantInvoiceFieldErrors) {
  if (typeof document === "undefined") return;

  for (const key of Object.keys(errors)) {
    const anchor = fieldAnchor(key);
    if (anchor && focusField(anchor)) return;
  }
}
