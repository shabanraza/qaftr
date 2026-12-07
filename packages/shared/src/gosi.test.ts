import { describe, expect, it } from "bun:test";
import { GOSI_MAX_CONTRIBUTORY_WAGE, calculateGosi, gosiPensionRateBp } from "./gosi";
import type { GosiInput } from "./gosi";

const input = (patch: Partial<GosiInput> = {}): GosiInput => ({
  basicSalary: 8000,
  housingAllowance: 2000,
  otherAllowances: 1000,
  nationality: "saudi",
  scheme: "legacy",
  asOf: "2026-12-07",
  ...patch,
});

describe("gosiPensionRateBp", () => {
  it("is 9% a side for contributors on the 1421H law, whatever the date", () => {
    expect(gosiPensionRateBp("legacy", "2024-01-01")).toBe(900);
    expect(gosiPensionRateBp("legacy", "2030-01-01")).toBe(900);
  });

  it("steps up half a point a side each July for new entrants until 11%", () => {
    expect(gosiPensionRateBp("new_entrant", "2024-07-03")).toBe(900);
    expect(gosiPensionRateBp("new_entrant", "2025-06-30")).toBe(900);
    expect(gosiPensionRateBp("new_entrant", "2025-07-01")).toBe(950);
    expect(gosiPensionRateBp("new_entrant", "2026-06-30")).toBe(950);
    expect(gosiPensionRateBp("new_entrant", "2026-07-01")).toBe(1000);
    expect(gosiPensionRateBp("new_entrant", "2027-07-01")).toBe(1050);
    expect(gosiPensionRateBp("new_entrant", "2028-07-01")).toBe(1100);
    expect(gosiPensionRateBp("new_entrant", "2035-01-01")).toBe(1100);
  });
});

describe("calculateGosi: Saudi on the 1421H law", () => {
  const r = calculateGosi(input())!;

  it("uses basic salary plus housing as the contributory wage", () => {
    expect(r.contributoryWage).toBe("10000.00");
    expect(r.capped).toBe(false);
    expect(r.grossSalary).toBe("11000.00");
  });

  it("deducts 9% pension and 0.75% unemployment from the employee", () => {
    expect(r.rates).toEqual({
      pensionEmployee: 900,
      pensionEmployer: 900,
      unemploymentEmployee: 75,
      unemploymentEmployer: 75,
      hazardsEmployer: 200,
    });
    expect(r.employee).toEqual({ pension: "900.00", unemployment: "75.00", total: "975.00" });
  });

  it("charges the employer 9% pension, 0.75% unemployment and 2% occupational hazards", () => {
    expect(r.employer).toEqual({ pension: "900.00", unemployment: "75.00", hazards: "200.00", total: "1175.00" });
    expect(r.totalContribution).toBe("2150.00");
  });

  it("takes only the employee share off the gross salary", () => {
    expect(r.netSalary).toBe("10025.00");
  });
});

describe("calculateGosi: Saudi new entrant", () => {
  it("applies the 10% step in December 2026", () => {
    const r = calculateGosi(input({ scheme: "new_entrant" }))!;
    expect(r.employee).toEqual({ pension: "1000.00", unemployment: "75.00", total: "1075.00" });
    expect(r.employer).toEqual({ pension: "1000.00", unemployment: "75.00", hazards: "200.00", total: "1275.00" });
    expect(r.netSalary).toBe("9925.00");
  });

  it("applies the 9.5% step before July 2026", () => {
    const r = calculateGosi(input({ scheme: "new_entrant", asOf: "2026-03-01" }))!;
    expect(r.employee.pension).toBe("950.00");
    expect(r.employer.total).toBe("1225.00");
  });
});

describe("calculateGosi: non-Saudi", () => {
  it("charges only 2% occupational hazards to the employer and deducts nothing", () => {
    const r = calculateGosi(input({ nationality: "non_saudi", scheme: "new_entrant" }))!;
    expect(r.rates).toEqual({
      pensionEmployee: 0,
      pensionEmployer: 0,
      unemploymentEmployee: 0,
      unemploymentEmployer: 0,
      hazardsEmployer: 200,
    });
    expect(r.employee.total).toBe("0.00");
    expect(r.employer).toEqual({ pension: "0.00", unemployment: "0.00", hazards: "200.00", total: "200.00" });
    expect(r.netSalary).toBe("11000.00");
  });
});

describe("calculateGosi: limits and rounding", () => {
  it("caps the contributory wage at 45,000", () => {
    expect(GOSI_MAX_CONTRIBUTORY_WAGE).toBe(45000);
    const r = calculateGosi(input({ basicSalary: 50000, housingAllowance: 12500, otherAllowances: 0 }))!;
    expect(r.contributoryWage).toBe("45000.00");
    expect(r.capped).toBe(true);
    expect(r.employee.total).toBe("4387.50");
    expect(r.netSalary).toBe("58112.50");
  });

  it("leaves other allowances out of the contributory wage", () => {
    const r = calculateGosi(input({ basicSalary: 4000, housingAllowance: 0, otherAllowances: 3000 }))!;
    expect(r.contributoryWage).toBe("4000.00");
    expect(r.employee.total).toBe("390.00");
    expect(r.netSalary).toBe("6610.00");
  });

  it("rounds each contribution to the halala, half up", () => {
    const r = calculateGosi(input({ basicSalary: 3333.33, housingAllowance: 0, otherAllowances: 0 }))!;
    expect(r.employee.pension).toBe("300.00");
    expect(r.employee.unemployment).toBe("25.00");
    expect(r.employer.hazards).toBe("66.67");
  });

  it("rejects bad input", () => {
    expect(calculateGosi(input({ basicSalary: 0 }))).toBeNull();
    expect(calculateGosi(input({ basicSalary: Number.NaN }))).toBeNull();
    expect(calculateGosi(input({ housingAllowance: -1 }))).toBeNull();
    expect(calculateGosi(input({ otherAllowances: 1e12 }))).toBeNull();
    expect(calculateGosi(input({ asOf: "soon" }))).toBeNull();
  });
});
