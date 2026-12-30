import { describe, expect, it } from "bun:test";
import { checkSavedTotals, computeInvoiceTotals, totalsMatch } from "./invoice-totals";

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

describe("checkSavedTotals", () => {
  const line = (qty: string, unitPrice: string, lineTotal: string) => ({ qty, unitPrice, lineTotal });

  it("accepts totals that add up", () => {
    expect(checkSavedTotals({ subtotal: "100.00", vatAmount: "15.00", total: "115.00" }, [line("2.000", "50.00", "100.00")])).toEqual({ kind: "ok" });
  });

  it("corrects VAT that older code rounded down", () => {
    expect(checkSavedTotals({ subtotal: "100.10", vatAmount: "15.01", total: "115.11" }, [line("1.000", "100.10", "100.10")])).toEqual({
      kind: "vat-rounding",
      vatAmount: "15.02",
      total: "115.12",
    });
  });

  it("never touches an amount whose price was cut to two decimals when it was saved", () => {
    // 1000 at 0.125 = 125.00, saved with the price 0.13, which would give 130.00.
    expect(checkSavedTotals({ subtotal: "125.00", vatAmount: "18.75", total: "143.75" }, [line("1000.000", "0.13", "125.00")])).toEqual({ kind: "line-totals" });
  });

  it("does not correct more than one halala, nor a subtotal that is not the sum of its lines", () => {
    const lines = [line("1", "100.00", "100.00")];
    expect(checkSavedTotals({ subtotal: "100.00", vatAmount: "14.98", total: "114.98" }, lines)).toEqual({ kind: "line-totals" });
    expect(checkSavedTotals({ subtotal: "100.01", vatAmount: "15.00", total: "115.01" }, lines)).toEqual({ kind: "line-totals" });
  });
});
