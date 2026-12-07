/**
 * GOSI (المؤسسة العامة للتأمينات الاجتماعية) contributions for a private-sector
 * employee in Saudi Arabia, and the net salary after the employee's share.
 *
 * Sources, read on gosi.gov.sa on 2026-12-07:
 * - Social Insurance Law 1445H, Royal Decree M/273 and Council of Ministers
 *   Resolution 1022 (https://www.gosi.gov.sa/ar/SystemsAndRegulations/newSystem):
 *   - Law art. 8(2): the contributory wage is capped at SAR 45,000 a month.
 *   - Executive regulations art. 17: the contributory wage is the basic wage
 *     (commission and a percentage of sales or profits count as basic) plus the
 *     cash housing allowance; in-kind housing is valued at two months' basic wage.
 *   - Decree clause 3: the pension contribution is phased in for the people the
 *     new law applies to: 18% for the first twelve months from the law taking
 *     effect, then 19%, 20%, 21% and 22%, each for twelve months, half paid by
 *     the employer and half by the contributor.
 *   - Decree clause 2: the new law does not apply to contributors who have
 *     earlier contribution periods (they stay on the 1421H law).
 *   - Law art. 29: occupational hazards 2%, paid by the employer.
 *   - Resolution 1022 clause 6: unemployment insurance 1.5%, half each.
 *   - Law art. 63: in force the day after issue (3 July 2024).
 * - Social Insurance Law 1421H (https://www.gosi.gov.sa/ar/SystemsAndRegulations/SocialInsurance):
 *   - Art. 18: occupational hazards 2% on the employer; pension 18%, 9% from
 *     the employer and 9% from the contributor.
 *   - Art. 4: occupational hazards cover every worker of any nationality; the
 *     pension branch covers Saudi workers.
 *
 * - GOSI awareness platform for employers
 *   (https://awareness.gosi.gov.sa/businessJourney.html): the first pension
 *   step was on 1 July 2025, then 0.5% a side each year up to the fifth year
 *   (11%); SANED is 0.75% employer + 0.75% contributor.
 * - Unemployment Insurance Law (https://www.gosi.gov.sa/ar/SystemsAndRegulations/Saned):
 *   art. 3: mandatory for all Saudi workers who are in the pension branch, so
 *   the rate is the same under the 1421H and 1445H laws and non-Saudis are
 *   outside it; the contribution stops when the contributor reaches sixty
 *   (not handled here). Art. 7: half paid by each side.
 *
 * Inferred, not stated by GOSI as dates: the 2026, 2027 and 2028 steps are
 * taken on 1 July, one year after the first.
 * No minimum contributory wage is applied: the law leaves the figure to the
 * competent authority and no current GOSI figure was found.
 * See docs/REGULATORY_CLAIMS_2026-11-13.md.
 */

export type GosiNationality = "saudi" | "non_saudi";
/** "legacy": first registered before 3 July 2024 (1421H law). "new_entrant": no earlier contribution periods. */
export type GosiScheme = "legacy" | "new_entrant";

export interface GosiInput {
  basicSalary: number;
  housingAllowance: number;
  otherAllowances: number;
  nationality: GosiNationality;
  /** Ignored for non-Saudis. */
  scheme: GosiScheme;
  /** The month being calculated, as a YYYY-MM-DD date in it. */
  asOf: string;
}

/** Rates in basis points (900 = 9%). */
export interface GosiRates {
  pensionEmployee: number;
  pensionEmployer: number;
  unemploymentEmployee: number;
  unemploymentEmployer: number;
  hazardsEmployer: number;
}

export interface GosiResult {
  contributoryWage: string;
  /** True when basic + housing was above the cap. */
  capped: boolean;
  grossSalary: string;
  rates: GosiRates;
  employee: { pension: string; unemployment: string; total: string };
  employer: { pension: string; unemployment: string; hazards: string; total: string };
  totalContribution: string;
  netSalary: string;
}

export const GOSI_MAX_CONTRIBUTORY_WAGE = 45_000;
/** Largest salary component accepted; beyond this the input is almost certainly a typo. */
export const MAX_GOSI_AMOUNT = 10_000_000;

const UNEMPLOYMENT_BP = 75;
const HAZARDS_BP = 200;
const LEGACY_PENSION_BP = 900;
/** Pension rate per side for new entrants, from the first day it applies. */
const NEW_ENTRANT_PENSION_STEPS: ReadonlyArray<readonly [from: string, bp: number]> = [
  ["2028-07-01", 1100],
  ["2027-07-01", 1050],
  ["2026-07-01", 1000],
  ["2025-07-01", 950],
  ["2024-07-03", 900],
];

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Pension contribution per side (employee = employer) in basis points. */
export function gosiPensionRateBp(scheme: GosiScheme, asOf: string): number {
  if (scheme === "legacy") return LEGACY_PENSION_BP;
  return NEW_ENTRANT_PENSION_STEPS.find(([from]) => asOf >= from)?.[1] ?? LEGACY_PENSION_BP;
}

function toHalalas(value: number): bigint {
  return BigInt(Math.round(Number((value * 100).toPrecision(15))));
}

function formatHalalas(halalas: bigint): string {
  return `${halalas / 100n}.${(halalas % 100n).toString().padStart(2, "0")}`;
}

/** `amount` × basis points, rounded half up to the halala. */
function share(amount: bigint, bp: number): bigint {
  return (amount * BigInt(bp) * 2n + 10_000n) / 20_000n;
}

const validAmount = (n: number) => Number.isFinite(n) && n >= 0 && n <= MAX_GOSI_AMOUNT;

export function calculateGosi(input: GosiInput): GosiResult | null {
  const { basicSalary, housingAllowance, otherAllowances, nationality, scheme, asOf } = input;
  if (![basicSalary, housingAllowance, otherAllowances].every(validAmount) || basicSalary <= 0) return null;
  if (!ISO_DATE.test(asOf)) return null;

  const basic = toHalalas(basicSalary);
  const housing = toHalalas(housingAllowance);
  const gross = basic + housing + toHalalas(otherAllowances);
  const cap = BigInt(GOSI_MAX_CONTRIBUTORY_WAGE * 100);
  const capped = basic + housing > cap;
  const wage = capped ? cap : basic + housing;

  const saudi = nationality === "saudi";
  const pensionBp = saudi ? gosiPensionRateBp(scheme, asOf) : 0;
  const unemploymentBp = saudi ? UNEMPLOYMENT_BP : 0;
  const rates: GosiRates = {
    pensionEmployee: pensionBp,
    pensionEmployer: pensionBp,
    unemploymentEmployee: unemploymentBp,
    unemploymentEmployer: unemploymentBp,
    hazardsEmployer: HAZARDS_BP,
  };

  const pension = share(wage, pensionBp);
  const unemployment = share(wage, unemploymentBp);
  const hazards = share(wage, HAZARDS_BP);
  const employeeTotal = pension + unemployment;
  const employerTotal = pension + unemployment + hazards;

  return {
    contributoryWage: formatHalalas(wage),
    capped,
    grossSalary: formatHalalas(gross),
    rates,
    employee: {
      pension: formatHalalas(pension),
      unemployment: formatHalalas(unemployment),
      total: formatHalalas(employeeTotal),
    },
    employer: {
      pension: formatHalalas(pension),
      unemployment: formatHalalas(unemployment),
      hazards: formatHalalas(hazards),
      total: formatHalalas(employerTotal),
    },
    totalContribution: formatHalalas(employeeTotal + employerTotal),
    netSalary: formatHalalas(gross - employeeTotal),
  };
}
