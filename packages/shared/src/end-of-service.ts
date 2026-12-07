/**
 * End-of-service award (مكافأة نهاية الخدمة) under the Saudi Labor Law.
 *
 * Source: the law text published by the Ministry of Human Resources and Social
 * Development, https://www.hrsd.gov.sa/node/5576001 (read 2026-12-07):
 * - Article 84: half a month's wage for each of the first five years and one
 *   month's wage for each later year; the last wage is the basis; part years
 *   are paid in proportion to the time worked.
 * - Article 85 (resignation): one third after at least two and at most five
 *   consecutive years, two thirds for more than five and less than ten years,
 *   the full award from ten years. Under two years the article grants nothing.
 * - Article 87: the full award when the worker leaves because of force majeure,
 *   and for a female worker who ends the contract within six months of her
 *   marriage or three months of giving birth.
 * - Article 81: a worker who leaves without notice for one of the listed
 *   employer breaches keeps all statutory rights (full award).
 * - Article 80: in the listed cases the employer may end the contract
 *   "without award, notice or compensation" (no award).
 *
 * The same text is in the ministry's PDF of the law (title page lists Royal
 * Decree M/44 of 8/2/1446), where articles 84 to 88 carry no amendment note:
 * https://www.hrsd.gov.sa/sites/default/files/2025-11/labor-law.pdf
 *
 * Not set by the law: how a part year is counted. This file uses whole months
 * as twelfths of a year and days as 1/360 of a year (30-day months). The
 * ministry's calculator took years, months and days as separate inputs (user
 * guide, 2021), but its page was gone on 2026-12-07 and Qiwa's calculator
 * refused the request, so no result was compared.
 * See docs/REGULATORY_CLAIMS_2026-11-13.md.
 */

export const END_OF_SERVICE_REASONS = [
  "employer_or_contract_end",
  "resignation",
  "article_87",
  "article_81",
  "article_80",
] as const;
export type EndOfServiceReason = (typeof END_OF_SERVICE_REASONS)[number];

export interface ServicePeriod {
  years: number;
  months: number;
  days: number;
}

export interface EndOfServiceInput {
  /** Last monthly wage in SAR (basic plus the allowances that count as wage). */
  monthlyWage: number;
  service: ServicePeriod;
  reason: EndOfServiceReason;
}

/** Share of the article 84 award that is payable. */
export type EndOfServiceShare = "none" | "third" | "two_thirds" | "full";

export interface EndOfServiceResult {
  monthlyWage: string;
  /** Service period after carrying months into years, and days beyond 30 into months. */
  service: ServicePeriod;
  /** Award for the first five years (half a month's wage per year). */
  firstFiveYearsAward: string;
  /** Award for the years after the fifth (one month's wage per year). */
  laterYearsAward: string;
  /** Article 84 award before the reason for leaving is applied. */
  fullAward: string;
  share: EndOfServiceShare;
  payable: string;
}

/** Largest wage accepted; beyond this the input is almost certainly a typo. */
export const MAX_END_OF_SERVICE_WAGE = 10_000_000;
const MAX_SERVICE_YEARS = 70;
const DAYS_PER_YEAR = 360;
const DAYS_PER_MONTH = 30;
const FIVE_YEARS = 5 * DAYS_PER_YEAR;

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseIsoDate(iso: string): Date | null {
  const m = ISO_DATE.exec(iso);
  if (!m) return null;
  const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return date.toISOString().slice(0, 10) === iso ? date : null;
}

/** `start` moved forward by whole months, keeping the day (clamped to the month's end). */
function addMonths(start: Date, months: number): Date {
  const y = start.getUTCFullYear();
  const m = start.getUTCMonth() + months;
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(start.getUTCDate(), lastDay)));
}

/**
 * Whole years, months and days from the first working day to the last working
 * day, both counted (1 Jan to 31 Dec is one year). Null for invalid dates or
 * an end before the start.
 */
export function servicePeriodBetween(startIso: string, endIso: string): ServicePeriod | null {
  const start = parseIsoDate(startIso);
  const last = parseIsoDate(endIso);
  if (!start || !last || last < start) return null;
  const end = new Date(last.getTime() + 86_400_000);
  let months = (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + (end.getUTCMonth() - start.getUTCMonth());
  if (addMonths(start, months) > end) months -= 1;
  const days = Math.round((end.getTime() - addMonths(start, months).getTime()) / 86_400_000);
  return { years: Math.floor(months / 12), months: months % 12, days };
}

function toHalalas(value: number): bigint {
  return BigInt(Math.round(Number((value * 100).toPrecision(15))));
}

function divRoundHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (numerator * 2n + denominator) / (denominator * 2n);
}

function formatHalalas(halalas: bigint): string {
  return `${halalas / 100n}.${(halalas % 100n).toString().padStart(2, "0")}`;
}

const wholeNonNegative = (n: number) => Number.isInteger(n) && n >= 0;

function shareFor(reason: EndOfServiceReason, serviceDays: number): EndOfServiceShare {
  if (reason === "article_80") return "none";
  if (reason !== "resignation") return "full";
  if (serviceDays < 2 * DAYS_PER_YEAR) return "none";
  if (serviceDays <= FIVE_YEARS) return "third";
  if (serviceDays < 10 * DAYS_PER_YEAR) return "two_thirds";
  return "full";
}

export function calculateEndOfService(input: EndOfServiceInput): EndOfServiceResult | null {
  const { monthlyWage, service, reason } = input;
  if (!Number.isFinite(monthlyWage) || monthlyWage <= 0 || monthlyWage > MAX_END_OF_SERVICE_WAGE) return null;
  if (![service.years, service.months, service.days].every(wholeNonNegative)) return null;

  // Days carry into months only beyond 30: between two dates a remainder of
  // exactly 30 days (in a 31-day month) is still short of a whole month.
  const carryDays = service.days > DAYS_PER_MONTH;
  const totalMonths = service.years * 12 + service.months + (carryDays ? Math.floor(service.days / DAYS_PER_MONTH) : 0);
  const restDays = carryDays ? service.days % DAYS_PER_MONTH : service.days;
  const serviceDays = totalMonths * DAYS_PER_MONTH + restDays;
  if (serviceDays === 0 || serviceDays > MAX_SERVICE_YEARS * DAYS_PER_YEAR) return null;
  // for the article 85 thresholds a part month never counts as a whole one
  const thresholdDays = totalMonths * DAYS_PER_MONTH + Math.min(restDays, DAYS_PER_MONTH - 1);

  const wage = toHalalas(monthlyWage);
  if (wage === 0n) return null;
  const firstDays = BigInt(Math.min(serviceDays, FIVE_YEARS));
  const laterDays = BigInt(Math.max(serviceDays - FIVE_YEARS, 0));
  // half a month's wage per 360 days, then a full month's wage per 360 days
  const first = divRoundHalfUp(wage * firstDays, BigInt(2 * DAYS_PER_YEAR));
  const later = divRoundHalfUp(wage * laterDays, BigInt(DAYS_PER_YEAR));
  const full = first + later;

  const share = shareFor(reason, thresholdDays);
  const payable =
    share === "full" ? full : share === "two_thirds" ? divRoundHalfUp(full * 2n, 3n) : share === "third" ? divRoundHalfUp(full, 3n) : 0n;

  return {
    monthlyWage: formatHalalas(wage),
    service: {
      years: Math.floor(totalMonths / 12),
      months: totalMonths % 12,
      days: restDays,
    },
    firstFiveYearsAward: formatHalalas(first),
    laterYearsAward: formatHalalas(later),
    fullAward: formatHalalas(full),
    share,
    payable: formatHalalas(payable),
  };
}
