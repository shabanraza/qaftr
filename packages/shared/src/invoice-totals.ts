import { parseLocaleDecimal } from "./numbers";
/** Saudi standard VAT rate applied to invoice line items. */
export const VAT_RATE = 0.15;

export interface LineItemForTotals {
  description: string;
  qty: string;
  unitPrice: string;
  sortOrder?: number;
}

export interface ComputedLineItem extends LineItemForTotals {
  lineTotal: string;
  sortOrder: number;
}

export interface ComputedInvoiceTotals {
  subtotal: string;
  vatAmount: string;
  total: string;
  lineItems: ComputedLineItem[];
}

/** Half-up to 2 decimals, without binary float noise (1527.345 → 1527.35). */
function round2(value: number): number {
  return Math.round(Number((value * 100).toPrecision(15))) / 100;
}

function roundMoney(value: number): string {
  return round2(value).toFixed(2);
}

function roundQty(value: number): string {
  return (Math.round(value * 1000) / 1000).toFixed(3);
}

export function computeInvoiceTotals(items: LineItemForTotals[]): ComputedInvoiceTotals {
  let subtotal = 0;
  const lineItems = items.map((item, index) => {
    const qty = parseLocaleDecimal(item.qty) || 0;
    const unitPrice = parseLocaleDecimal(item.unitPrice) || 0;
    const lineTotal = round2(qty * unitPrice);
    subtotal += lineTotal;

    return {
      description: item.description,
      qty: roundQty(qty),
      unitPrice: roundMoney(unitPrice),
      lineTotal: roundMoney(lineTotal),
      sortOrder: item.sortOrder ?? index,
    };
  });

  subtotal = round2(subtotal);
  const vatAmount = round2(subtotal * VAT_RATE);
  const total = round2(subtotal + vatAmount);

  return {
    subtotal: roundMoney(subtotal),
    vatAmount: roundMoney(vatAmount),
    total: roundMoney(total),
    lineItems,
  };
}

/**
 * The server saves its own totals; this only catches a client that computed
 * something else. One halala is allowed for installed apps with older rounding.
 */
export function totalsMatch(
  computed: Pick<ComputedInvoiceTotals, "subtotal" | "vatAmount" | "total">,
  submitted: { subtotal: string; vatAmount: string; total: string },
): boolean {
  const close = (a: string, b: string) => Math.abs(Number(a) - Number(b)) < 0.0101;
  return (
    close(computed.subtotal, submitted.subtotal) &&
    close(computed.vatAmount, submitted.vatAmount) &&
    close(computed.total, submitted.total)
  );
}

export type SavedTotalsCheck =
  | { kind: "ok" }
  /** Older code rounded VAT down by a halala: what VAT and total should be. */
  | { kind: "vat-rounding"; vatAmount: string; total: string }
  /** Quantity × price does not give the saved amounts, e.g. a price cut to two decimals when saved. */
  | { kind: "line-totals" };

/**
 * Whether saved amounts add up the way ZATCA adds them. An amount the customer has
 * accepted is never worked out again from the saved price: only VAT may be
 * corrected, by one halala, and only when every line and the subtotal stand.
 */
export function checkSavedTotals(
  saved: { subtotal: string; vatAmount: string; total: string },
  lines: Array<{ qty: string; unitPrice: string; lineTotal: string }>,
): SavedTotalsCheck {
  const cents = (s: string) => Math.round(Number(s) * 100);
  const right = computeInvoiceTotals(lines.map((l) => ({ ...l, description: "" })));
  const standing =
    cents(right.subtotal) === cents(saved.subtotal) && right.lineItems.every((l, i) => cents(l.lineTotal) === cents(lines[i]!.lineTotal));
  const vat = Math.abs(cents(right.vatAmount) - cents(saved.vatAmount));
  const total = Math.abs(cents(right.total) - cents(saved.total));
  if (!standing || vat > 1 || total > 1) return { kind: "line-totals" };
  return vat || total ? { kind: "vat-rounding", vatAmount: right.vatAmount, total: right.total } : { kind: "ok" };
}
