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
