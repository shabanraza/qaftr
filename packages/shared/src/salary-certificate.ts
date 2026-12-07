/**
 * Salary certificate letter (خطاب تعريف بالراتب) issued by an employer for an
 * employee. The letter has no legally fixed form; these checks only make sure
 * the fields a bank or embassy looks for are filled in.
 */
import { parseLocaleDecimal } from "./numbers";
import { MAX_DOCUMENT_AMOUNT } from "./sa-documents";
import type { DocumentIssue, DocumentValidation } from "./sa-documents";

export interface SalaryCertificateInput {
  /** Letter date, YYYY-MM-DD. */
  date: string;
  companyName: string;
  employeeName: string;
  /** National ID (starts with 1) or iqama number (starts with 2), 10 digits. */
  idNumber: string;
  nationality: string;
  jobTitle: string;
  /** YYYY-MM-DD. */
  joiningDate: string;
  basicSalary: string;
  housingAllowance: string;
  transportAllowance: string;
  otherAllowances: string;
}

export type SalaryCertificateIssueCode =
  | "DATE_REQUIRED"
  | "COMPANY_NAME_REQUIRED"
  | "EMPLOYEE_NAME_REQUIRED"
  | "ID_NUMBER_INVALID"
  | "NATIONALITY_REQUIRED"
  | "JOB_TITLE_REQUIRED"
  | "JOINING_DATE_REQUIRED"
  | "JOINING_DATE_AFTER_DATE"
  | "BASIC_SALARY_INVALID"
  | "ALLOWANCE_INVALID"
  | "AMOUNT_TOO_LARGE";

export interface SalaryCertificateTotals {
  basicSalary: string;
  housingAllowance: string;
  transportAllowance: string;
  otherAllowances: string;
  total: string;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const blank = (v: string) => !v.trim();

/** ASCII digits of a national ID / iqama number, or "" when it is not 10 digits starting with 1 or 2. */
export function normalizeSaudiIdNumber(raw: string): string {
  const digits = raw
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\s-]/g, "");
  return /^[12]\d{9}$/.test(digits) ? digits : "";
}

/** Halalas of a typed amount; blank is zero, unreadable or negative is null. */
function toHalalas(raw: string): bigint | null {
  if (blank(raw)) return 0n;
  const value = parseLocaleDecimal(raw.trim());
  if (!Number.isFinite(value) || value < 0) return null;
  return BigInt(Math.round(Number((value * 100).toPrecision(15))));
}

function formatHalalas(halalas: bigint): string {
  return `${halalas / 100n}.${(halalas % 100n).toString().padStart(2, "0")}`;
}

export function validateSalaryCertificate(
  input: SalaryCertificateInput,
): DocumentValidation<SalaryCertificateIssueCode> {
  const issues: DocumentIssue<SalaryCertificateIssueCode>[] = [];
  if (!ISO_DATE.test(input.date)) issues.push({ code: "DATE_REQUIRED" });
  if (blank(input.companyName)) issues.push({ code: "COMPANY_NAME_REQUIRED" });
  if (blank(input.employeeName)) issues.push({ code: "EMPLOYEE_NAME_REQUIRED" });
  if (!normalizeSaudiIdNumber(input.idNumber)) issues.push({ code: "ID_NUMBER_INVALID" });
  if (blank(input.nationality)) issues.push({ code: "NATIONALITY_REQUIRED" });
  if (blank(input.jobTitle)) issues.push({ code: "JOB_TITLE_REQUIRED" });
  if (!ISO_DATE.test(input.joiningDate)) issues.push({ code: "JOINING_DATE_REQUIRED" });
  else if (ISO_DATE.test(input.date) && input.joiningDate > input.date) issues.push({ code: "JOINING_DATE_AFTER_DATE" });

  const basic = toHalalas(input.basicSalary);
  const allowances = [input.housingAllowance, input.transportAllowance, input.otherAllowances].map(toHalalas);
  const max = BigInt(Math.round(MAX_DOCUMENT_AMOUNT * 100));
  if (basic === null || basic === 0n) issues.push({ code: "BASIC_SALARY_INVALID" });
  if (allowances.some((a) => a === null)) issues.push({ code: "ALLOWANCE_INVALID" });
  if ([basic, ...allowances].some((a) => a !== null && a > max)) issues.push({ code: "AMOUNT_TOO_LARGE" });
  return { valid: issues.length === 0, issues };
}

/** Salary lines and their total as "0.00" strings; an unreadable amount counts as zero. */
export function computeSalaryCertificateTotals(input: SalaryCertificateInput): SalaryCertificateTotals {
  const basic = toHalalas(input.basicSalary) ?? 0n;
  const housing = toHalalas(input.housingAllowance) ?? 0n;
  const transport = toHalalas(input.transportAllowance) ?? 0n;
  const other = toHalalas(input.otherAllowances) ?? 0n;
  return {
    basicSalary: formatHalalas(basic),
    housingAllowance: formatHalalas(housing),
    transportAllowance: formatHalalas(transport),
    otherAllowances: formatHalalas(other),
    total: formatHalalas(basic + housing + transport + other),
  };
}
