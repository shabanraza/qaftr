import { describe, expect, it } from "bun:test";
import { calculateEndOfService, servicePeriodBetween } from "./end-of-service";
import type { EndOfServiceInput } from "./end-of-service";

const input = (patch: Partial<EndOfServiceInput> = {}): EndOfServiceInput => ({
  monthlyWage: 10000,
  service: { years: 5, months: 0, days: 0 },
  reason: "employer_or_contract_end",
  ...patch,
});

describe("servicePeriodBetween", () => {
  it("counts the last working day, so 1 Jan to 31 Dec is a full year", () => {
    expect(servicePeriodBetween("2020-01-01", "2024-12-31")).toEqual({ years: 5, months: 0, days: 0 });
  });

  it("splits a part year into whole months and days", () => {
    expect(servicePeriodBetween("2020-01-01", "2023-07-15")).toEqual({ years: 3, months: 6, days: 15 });
    expect(servicePeriodBetween("2024-01-15", "2024-02-14")).toEqual({ years: 0, months: 1, days: 0 });
  });

  it("returns null for bad or reversed dates", () => {
    expect(servicePeriodBetween("2024-05-01", "2024-04-30")).toBeNull();
    expect(servicePeriodBetween("", "2024-04-30")).toBeNull();
    expect(servicePeriodBetween("2024-02-30", "2024-04-30")).toBeNull();
  });
});

describe("calculateEndOfService: article 84 (full award)", () => {
  it("pays half a month's wage per year for the first five years", () => {
    const r = calculateEndOfService(input())!;
    expect(r.firstFiveYearsAward).toBe("25000.00");
    expect(r.laterYearsAward).toBe("0.00");
    expect(r.fullAward).toBe("25000.00");
    expect(r.share).toBe("full");
    expect(r.payable).toBe("25000.00");
  });

  it("pays a full month's wage per year after the fifth year", () => {
    const r = calculateEndOfService(input({ service: { years: 8, months: 0, days: 0 } }))!;
    expect(r.firstFiveYearsAward).toBe("25000.00");
    expect(r.laterYearsAward).toBe("30000.00");
    expect(r.payable).toBe("55000.00");
  });

  it("pro-rates part years by months and days (30-day months)", () => {
    // 3 years 6 months = 3.5 years x 5,000
    expect(calculateEndOfService(input({ service: { years: 3, months: 6, days: 0 } }))!.payable).toBe("17500.00");
    // 6 years 3 months 15 days: 25,000 + (1 + 105/360) x 10,000
    expect(calculateEndOfService(input({ service: { years: 6, months: 3, days: 15 } }))!.payable).toBe("37916.67");
  });

  it("pays the award even for less than two years when the employer ends the contract", () => {
    expect(calculateEndOfService(input({ service: { years: 1, months: 0, days: 0 } }))!.payable).toBe("5000.00");
  });
});

describe("calculateEndOfService: article 85 (resignation)", () => {
  const resign = (years: number, months = 0, days = 0) =>
    calculateEndOfService(input({ reason: "resignation", service: { years, months, days } }))!;

  it("pays nothing before two years", () => {
    const r = resign(1, 11, 29);
    expect(r.share).toBe("none");
    expect(r.payable).toBe("0.00");
    expect(r.fullAward).toBe("9986.11");
  });

  it("pays one third from two years up to and including five years", () => {
    expect(resign(2).share).toBe("third");
    expect(resign(2).payable).toBe("3333.33");
    expect(resign(5).share).toBe("third");
    expect(resign(5).payable).toBe("8333.33");
  });

  it("pays two thirds for more than five and less than ten years", () => {
    expect(resign(5, 0, 1).share).toBe("two_thirds");
    expect(resign(7).payable).toBe("30000.00");
    expect(resign(9, 11, 29).share).toBe("two_thirds");
  });

  it("pays the full award from ten years", () => {
    const r = resign(10);
    expect(r.share).toBe("full");
    expect(r.payable).toBe("75000.00");
  });
});

describe("calculateEndOfService: other reasons", () => {
  it("pays the full award under article 87 and article 81 whatever the length of service", () => {
    for (const reason of ["article_87", "article_81"] as const) {
      const r = calculateEndOfService(input({ reason, service: { years: 1, months: 6, days: 0 } }))!;
      expect(r.share).toBe("full");
      expect(r.payable).toBe("7500.00");
    }
  });

  it("pays nothing when the employer dismisses under article 80", () => {
    const r = calculateEndOfService(input({ reason: "article_80", service: { years: 8, months: 0, days: 0 } }))!;
    expect(r.share).toBe("none");
    expect(r.payable).toBe("0.00");
    expect(r.fullAward).toBe("55000.00");
  });
});

describe("calculateEndOfService: input checks and rounding", () => {
  it("rejects a bad wage or service period", () => {
    expect(calculateEndOfService(input({ monthlyWage: 0 }))).toBeNull();
    expect(calculateEndOfService(input({ monthlyWage: Number.NaN }))).toBeNull();
    expect(calculateEndOfService(input({ monthlyWage: 1e12 }))).toBeNull();
    expect(calculateEndOfService(input({ service: { years: -1, months: 0, days: 0 } }))).toBeNull();
    expect(calculateEndOfService(input({ service: { years: 0, months: 0, days: 0 } }))).toBeNull();
    expect(calculateEndOfService(input({ service: { years: 1.5, months: 0, days: 0 } }))).toBeNull();
    expect(calculateEndOfService(input({ service: { years: 71, months: 0, days: 0 } }))).toBeNull();
  });

  it("normalises months and days that overflow", () => {
    const r = calculateEndOfService(input({ service: { years: 1, months: 14, days: 45 } }))!;
    expect(r.service).toEqual({ years: 2, months: 3, days: 15 });
  });

  it("keeps the two parts adding up to the full award, in halalas", () => {
    const r = calculateEndOfService(input({ monthlyWage: 7333.33, service: { years: 7, months: 5, days: 11 } }))!;
    expect(Number(r.firstFiveYearsAward) + Number(r.laterYearsAward)).toBeCloseTo(Number(r.fullAward), 2);
    expect(r.monthlyWage).toBe("7333.33");
  });

  it("does not round a 30-day remainder up to the next resignation threshold", () => {
    const resignBetween = (start: string, end: string) =>
      calculateEndOfService(input({ reason: "resignation", service: servicePeriodBetween(start, end)! }))!;
    // one day short of two years: last working day is the 30th of a 31-day month
    const short2 = resignBetween("2020-01-01", "2021-12-30");
    expect(short2.service).toEqual({ years: 1, months: 11, days: 30 });
    expect(short2.share).toBe("none");
    expect(short2.payable).toBe("0.00");
    expect(resignBetween("2020-01-01", "2021-12-31").share).toBe("third");
    expect(resignBetween("2020-01-01", "2029-12-30").share).toBe("two_thirds");
    expect(resignBetween("2020-01-01", "2029-12-31").share).toBe("full");
  });
});
