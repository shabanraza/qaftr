import { describe, expect, it } from "bun:test";
import { computeSalaryCertificateTotals, validateSalaryCertificate } from "./salary-certificate";
import type { SalaryCertificateInput } from "./salary-certificate";

const codes = (issues: { code: string }[]) => issues.map((i) => i.code);

function certificate(patch: Partial<SalaryCertificateInput> = {}): SalaryCertificateInput {
  return {
    date: "2026-12-07",
    companyName: "مؤسسة الأفق التجارية",
    employeeName: "محمد أحمد",
    idNumber: "1012345678",
    nationality: "سعودي",
    jobTitle: "محاسب",
    joiningDate: "2022-03-01",
    basicSalary: "6000",
    housingAllowance: "1500",
    transportAllowance: "500",
    otherAllowances: "",
    ...patch,
  };
}

describe("validateSalaryCertificate", () => {
  it("accepts a complete certificate", () => {
    expect(validateSalaryCertificate(certificate())).toEqual({ valid: true, issues: [] });
  });

  it("requires the date, company, employee, nationality, job title and joining date", () => {
    const r = validateSalaryCertificate(
      certificate({ date: "", companyName: " ", employeeName: "", nationality: "", jobTitle: "", joiningDate: "" }),
    );
    expect(codes(r.issues)).toEqual([
      "DATE_REQUIRED",
      "COMPANY_NAME_REQUIRED",
      "EMPLOYEE_NAME_REQUIRED",
      "NATIONALITY_REQUIRED",
      "JOB_TITLE_REQUIRED",
      "JOINING_DATE_REQUIRED",
    ]);
  });

  it("accepts a 10-digit national ID (starts with 1) or iqama (starts with 2), in any digit script", () => {
    expect(validateSalaryCertificate(certificate({ idNumber: "2456789012" })).valid).toBe(true);
    expect(validateSalaryCertificate(certificate({ idNumber: "١٠١٢٣٤٥٦٧٨" })).valid).toBe(true);
    expect(validateSalaryCertificate(certificate({ idNumber: " 1012 345 678 " })).valid).toBe(true);
  });

  it("rejects a missing, short or wrongly prefixed ID number", () => {
    for (const idNumber of ["", "12345", "3012345678", "10123456789", "10123A5678"]) {
      expect(codes(validateSalaryCertificate(certificate({ idNumber })).issues)).toEqual(["ID_NUMBER_INVALID"]);
    }
  });

  it("rejects a joining date after the letter date", () => {
    expect(codes(validateSalaryCertificate(certificate({ joiningDate: "2026-12-08" })).issues)).toEqual([
      "JOINING_DATE_AFTER_DATE",
    ]);
    expect(validateSalaryCertificate(certificate({ joiningDate: "2026-12-07" })).valid).toBe(true);
  });

  it("requires a positive basic salary and treats blank allowances as zero", () => {
    expect(codes(validateSalaryCertificate(certificate({ basicSalary: "" })).issues)).toEqual(["BASIC_SALARY_INVALID"]);
    expect(codes(validateSalaryCertificate(certificate({ basicSalary: "0" })).issues)).toEqual(["BASIC_SALARY_INVALID"]);
    expect(
      validateSalaryCertificate(certificate({ housingAllowance: "", transportAllowance: "", otherAllowances: "" })).valid,
    ).toBe(true);
  });

  it("rejects malformed or negative allowances and huge amounts", () => {
    expect(codes(validateSalaryCertificate(certificate({ housingAllowance: "12a" })).issues)).toEqual([
      "ALLOWANCE_INVALID",
    ]);
    expect(codes(validateSalaryCertificate(certificate({ otherAllowances: "-5" })).issues)).toEqual([
      "ALLOWANCE_INVALID",
    ]);
    expect(codes(validateSalaryCertificate(certificate({ basicSalary: "1000000000000" })).issues)).toEqual([
      "AMOUNT_TOO_LARGE",
    ]);
  });
});

describe("computeSalaryCertificateTotals", () => {
  it("adds the basic salary and allowances in halalas", () => {
    expect(computeSalaryCertificateTotals(certificate())).toEqual({
      basicSalary: "6000.00",
      housingAllowance: "1500.00",
      transportAllowance: "500.00",
      otherAllowances: "0.00",
      total: "8000.00",
    });
  });

  it("reads Arabic-Indic digits and keeps decimals exact", () => {
    const totals = computeSalaryCertificateTotals(
      certificate({ basicSalary: "٤٬٥٠٠٫١٠", housingAllowance: "0.20", transportAllowance: "", otherAllowances: "0.05" }),
    );
    expect(totals.total).toBe("4500.35");
  });

  it("counts an unreadable amount as zero", () => {
    expect(computeSalaryCertificateTotals(certificate({ housingAllowance: "abc" })).total).toBe("6500.00");
  });
});
