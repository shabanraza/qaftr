import {
  INSTANT_INVOICE_DRAFT_KEY,
  SAUDI_INVOICE_TYPE_STORAGE_KEY,
  createEmptyDraft,
  isSaudiInvoiceType,
  type InstantInvoiceDraft,
  type SaudiInvoiceType,
} from "@zatca/shared";

/** What a first visit starts with: the full tax invoice. */
export const FIRST_INVOICE_TYPE: SaudiInvoiceType = "standard";

/** Last invoice type the visitor chose (per browser; a convenience only). */
export function loadInvoiceTypePreference(): SaudiInvoiceType {
  if (typeof window === "undefined") return FIRST_INVOICE_TYPE;
  try {
    const stored = localStorage.getItem(SAUDI_INVOICE_TYPE_STORAGE_KEY);
    return isSaudiInvoiceType(stored) ? stored : FIRST_INVOICE_TYPE;
  } catch {
    return FIRST_INVOICE_TYPE;
  }
}

const BUSINESS_KEY = "qaftr:my-business";

/** The visitor's own business, kept in this browser after a download. */
export type RememberedBusiness = Pick<InstantInvoiceDraft, "sellerName" | "sellerVat" | "sellerAddress"> & {
  /** Number of the last invoice they downloaded or shared. */
  lastNumber: number;
};

export function loadBusiness(): RememberedBusiness | null {
  if (typeof window === "undefined") return null;
  try {
    const b = JSON.parse(localStorage.getItem(BUSINESS_KEY) ?? "null") as Partial<RememberedBusiness> | null;
    if (!b || typeof b !== "object") return null;
    const text = (v: unknown) => (typeof v === "string" ? v : "");
    return {
      sellerName: text(b.sellerName),
      sellerVat: text(b.sellerVat),
      sellerAddress: text(b.sellerAddress),
      lastNumber: Number.isInteger(b.lastNumber) && b.lastNumber! > 0 ? b.lastNumber! : 0,
    };
  } catch {
    return null;
  }
}

export function rememberBusiness(business: RememberedBusiness): boolean {
  try {
    localStorage.setItem(BUSINESS_KEY, JSON.stringify(business));
    return true;
  } catch {
    return false; // storage blocked: the details simply are not remembered
  }
}

export function forgetBusiness(): void {
  try {
    localStorage.removeItem(BUSINESS_KEY);
  } catch {
    // storage blocked: nothing was kept
  }
}

export function saveInvoiceTypePreference(type: SaudiInvoiceType): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(SAUDI_INVOICE_TYPE_STORAGE_KEY, type);
  } catch {
    // storage blocked: the choice simply is not remembered
  }
}

export function loadDraft(): InstantInvoiceDraft {
  const preferred = loadInvoiceTypePreference();
  if (typeof window === "undefined") return createEmptyDraft(preferred);
  try {
    const raw = sessionStorage.getItem(INSTANT_INVOICE_DRAFT_KEY);
    if (!raw) return createEmptyDraft(preferred);
    const draft = JSON.parse(raw) as InstantInvoiceDraft;
    return {
      ...draft,
      clientAddress: draft.clientAddress ?? "",
      supplyDate: draft.supplyDate ?? "",
      invoiceType: isSaudiInvoiceType(draft.invoiceType) ? draft.invoiceType : preferred,
    };
  } catch {
    return createEmptyDraft(preferred);
  }
}

/**
 * The draft to show after hydration, given the one rendered on the server.
 *
 * With nothing stored it keeps `current` (same line ids) and only applies the
 * remembered invoice type and business. Line edits find their row by id, and React can
 * replay edits typed before the restore commits on top of its result; a fresh
 * `createEmptyDraft()` id there would silently drop them.
 */
export function restoreDraft(current: InstantInvoiceDraft): InstantInvoiceDraft {
  if (typeof window === "undefined") return current;
  let raw: string | null = null;
  try {
    raw = sessionStorage.getItem(INSTANT_INVOICE_DRAFT_KEY);
  } catch {
    // storage blocked: fall through to the current draft
  }
  if (raw) return loadDraft();
  const preferred = loadInvoiceTypePreference();
  const business = loadBusiness();
  if (business) {
    const { sellerName, sellerVat, sellerAddress } = business;
    return { ...current, invoiceType: preferred, sellerName, sellerVat, sellerAddress };
  }
  return current.invoiceType === preferred ? current : { ...current, invoiceType: preferred };
}

export function saveDraft(draft: InstantInvoiceDraft): void {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(INSTANT_INVOICE_DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // storage blocked or full: the draft just is not restored on reload
  }
}

export function clearDraft(): void {
  if (typeof window === "undefined") return;
  sessionStorage.removeItem(INSTANT_INVOICE_DRAFT_KEY);
}

export const PENDING_SAVE_KEY = "qaftr:pending-invoice-save";

export function markPendingSave(): void {
  if (typeof window === "undefined") return;
  sessionStorage.setItem(PENDING_SAVE_KEY, "1");
}

export function clearPendingSave(): void {
  if (typeof window === "undefined") return;
  sessionStorage.removeItem(PENDING_SAVE_KEY);
}

export function consumePendingSave(): boolean {
  if (typeof window === "undefined") return false;
  const pending = sessionStorage.getItem(PENDING_SAVE_KEY);
  if (!pending) return false;
  sessionStorage.removeItem(PENDING_SAVE_KEY);
  return true;
}
