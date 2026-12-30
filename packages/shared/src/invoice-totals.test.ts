import { describe, expect, it } from "bun:test";
import { computeInvoiceTotals, totalsMatch } from "./invoice-totals";

describe("computeInvoiceTotals", () => {
  it("computes subtotal, VAT, and line totals from qty × unit price", () => {
    const result = computeInvoiceTotals([
      { description: "Consulting", qty: "2", unitPrice: "100.00" },
      { description: "Setup", qty: "1", unitPrice: "50.00" },
    ]);

    expect(result.subtotal).toBe("250.00");
    expect(result.vatAmount).toBe("37.50");
    expect(result.total).toBe("287.50");
    expect(result.lineItems[0]?.lineTotal).toBe("200.00");
    expect(result.lineItems[1]?.lineTotal).toBe("50.00");
  });

  it("rounds money to two decimal places", () => {
    const result = computeInvoiceTotals([
      { description: "Item", qty: "3", unitPrice: "10.005" },
    ]);

    expect(result.subtotal).toBe("30.02");
    expect(result.vatAmount).toBe("4.50");
    expect(result.total).toBe("34.52");
  });
});

describe("totalsMatch", () => {
  it("returns true when submitted totals match computed values", () => {
    const computed = computeInvoiceTotals([
      { description: "Item", qty: "1", unitPrice: "100.00" },
    ]);

    expect(
      totalsMatch(computed, {
        subtotal: "100.00",
        vatAmount: "15.00",
        total: "115.00",
      }),
    ).toBe(true);
  });

  it("returns false when client totals are tampered", () => {
    const computed = computeInvoiceTotals([
      { description: "Item", qty: "1", unitPrice: "100.00" },
    ]);

    expect(
      totalsMatch(computed, {
        subtotal: "1.00",
        vatAmount: "0.15",
        total: "1.15",
      }),
    ).toBe(false);
  });
});

describe("half a halala", () => {
  // 10,182.30 × 15% = 1,527.345, so VAT is 1,527.35. Binary floats said 1,527.34,
  // and ZATCA's own arithmetic then disagreed with the saved invoice.
  const items = [
    { description: "a", qty: "4.955", unitPrice: "639.77" },
    { description: "b", qty: "10", unitPrice: "189.23" },
    { description: "c", qty: "7", unitPrice: "731.42" },
  ];

  it("rounds up, as ZATCA does", () => {
    expect(computeInvoiceTotals(items)).toMatchObject({ subtotal: "10182.30", vatAmount: "1527.35", total: "11709.65" });
  });

  it("still accepts totals from an installed app that rounded down", () => {
    const computed = computeInvoiceTotals(items);
    expect(totalsMatch(computed, { subtotal: "10182.30", vatAmount: "1527.34", total: "11709.64" })).toBe(true);
    expect(totalsMatch(computed, { subtotal: "10182.30", vatAmount: "1527.30", total: "11709.60" })).toBe(false);
  });
});
