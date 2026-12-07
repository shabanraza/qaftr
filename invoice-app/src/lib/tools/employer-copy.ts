import type { EndOfServiceReason, EndOfServiceShare, ServicePeriod } from "@zatca/shared";
import type { MarketingLang } from "#/lib/marketing/lang";
import { toArabicIndic } from "#/lib/sa/format";

/**
 * Copy for the free employer calculators (end-of-service award, GOSI and net
 * salary). Saudi Arabic copy uses Arabic-Indic digits. Every legal statement
 * here is listed with its source in docs/REGULATORY_CLAIMS_2026-11-13.md.
 */
type Seo = { title: string; description: string };
type Faq = { question: string; answer: string }[];

type CalculatorCopy = {
  seo: Seo;
  /** Badge above the form. */
  chip: string;
  cardTitle: string;
  cardNote: string;
  resultsTitle: string;
  emptyHint: string;
  tooLargeHint: string;
  /** Call to action into Qaftr under the result. */
  ctaBody: string;
  cta: string;
  relatedTitle: string;
  related: { to: string; label: string }[];
  disclaimer: string;
  faqTitle: string;
  faq: Faq;
};

export type EndOfServiceCopy = CalculatorCopy & {
  wageLabel: string;
  amountPlaceholder: string;
  wageHint: string;
  periodModeLabel: string;
  modeDates: string;
  modeDuration: string;
  startLabel: string;
  endLabel: string;
  yearsLabel: string;
  monthsLabel: string;
  daysLabel: string;
  reasonLabel: string;
  reasons: Record<EndOfServiceReason, string>;
  invalidDatesHint: string;
  period: string;
  formatPeriod: (period: ServicePeriod) => string;
  firstFive: string;
  later: string;
  fullAward: string;
  shareLabel: string;
  shares: Record<EndOfServiceShare, string>;
  payable: string;
  /** Why this share applies, by reason (resignation: by share). */
  notes: Record<Exclude<EndOfServiceReason, "resignation">, string> & {
    resignation: Record<EndOfServiceShare, string>;
  };
  methodNote: string;
};

export type GosiCopy = CalculatorCopy & {
  basicLabel: string;
  housingLabel: string;
  otherLabel: string;
  amountPlaceholder: string;
  otherHint: string;
  nationalityLabel: string;
  saudi: string;
  nonSaudi: string;
  schemeLabel: string;
  legacy: string;
  newEntrant: string;
  schemeHint: string;
  nonSaudiNote: string;
  contributoryWage: string;
  cappedNote: string;
  employeeTitle: string;
  employerTitle: string;
  pension: string;
  unemployment: string;
  hazards: string;
  employeeTotal: string;
  employerTotal: string;
  totalContribution: string;
  gross: string;
  net: string;
};

type EmployerToolsCopy = { endOfService: EndOfServiceCopy; gosi: GosiCopy };

/** Arabic counted noun: واحد / مثنى / جمع (٣-١٠) / مفرد منصوب (١١+). */
function arCount(n: number, forms: readonly [one: string, two: string, few: string, many: string]): string {
  if (n === 1) return forms[0];
  if (n === 2) return forms[1];
  const digits = toArabicIndic(String(n));
  const lastTwo = n % 100;
  return `${digits} ${lastTwo >= 3 && lastTwo <= 10 ? forms[2] : forms[3]}`;
}

function formatPeriodAr({ years, months, days }: ServicePeriod): string {
  const parts = [
    years ? arCount(years, ["سنة واحدة", "سنتان", "سنوات", "سنة"]) : "",
    months ? arCount(months, ["شهر واحد", "شهران", "أشهر", "شهراً"]) : "",
    days ? arCount(days, ["يوم واحد", "يومان", "أيام", "يوماً"]) : "",
  ].filter(Boolean);
  return parts.join(" و");
}

function formatPeriodEn({ years, months, days }: ServicePeriod): string {
  const unit = (n: number, word: string) => (n ? `${n} ${word}${n === 1 ? "" : "s"}` : "");
  return [unit(years, "year"), unit(months, "month"), unit(days, "day")].filter(Boolean).join(", ");
}

const ar: EmployerToolsCopy = {
  endOfService: {
    seo: {
      title: "حاسبة نهاية الخدمة في السعودية — مكافأة نهاية الخدمة | قافتر",
      description:
        "احسب مكافأة نهاية الخدمة وفق نظام العمل السعودي: أدخل آخر أجر ومدة الخدمة وسبب انتهاء العلاقة، واعرف المبلغ مع خطوات الحساب. مجاناً ودون تسجيل.",
    },
    chip: "نظام العمل · المادة ٨٤",
    cardTitle: "حاسبة مكافأة نهاية الخدمة",
    cardNote: "نصف شهر عن كل سنة من السنوات الخمس الأولى، وشهر عن كل سنة بعدها.",
    wageLabel: "آخر أجر شهري (ر.س)",
    amountPlaceholder: "مثال: 8000",
    wageHint: "الأجر الفعلي الأخير: الأساسي مع البدلات المستحقة بموجب العقد.",
    periodModeLabel: "مدة الخدمة",
    modeDates: "بالتواريخ",
    modeDuration: "بالسنوات والأشهر",
    startLabel: "تاريخ بداية العمل",
    endLabel: "آخر يوم عمل",
    yearsLabel: "السنوات",
    monthsLabel: "الأشهر",
    daysLabel: "الأيام",
    reasonLabel: "سبب انتهاء العلاقة",
    reasons: {
      employer_or_contract_end: "انتهاء العقد، أو إنهاؤه من صاحب العمل، أو باتفاق الطرفين",
      resignation: "استقالة العامل",
      article_87: "ترك العمل لقوة قاهرة، أو إنهاء العاملة العقد بعد الزواج أو الوضع (المادة ٨٧)",
      article_81: "ترك العامل العمل لإحدى حالات المادة ٨١",
      article_80: "فسخ العقد من صاحب العمل لإحدى حالات المادة ٨٠",
    },
    resultsTitle: "النتيجة",
    emptyHint: "أدخل الأجر ومدة الخدمة لعرض الحساب.",
    invalidDatesHint: "آخر يوم عمل يجب أن يكون في تاريخ بداية العمل أو بعده.",
    tooLargeHint: "القيمة كبيرة جداً. راجع الأجر ومدة الخدمة.",
    period: "مدة الخدمة",
    formatPeriod: formatPeriodAr,
    firstFive: "عن السنوات الخمس الأولى (نصف شهر عن كل سنة)",
    later: "عن السنوات التالية (شهر عن كل سنة)",
    fullAward: "المكافأة كاملة (المادة ٨٤)",
    shareLabel: "المستحق حسب سبب الانتهاء",
    shares: { none: "لا مكافأة", third: "ثلث المكافأة", two_thirds: "ثلثا المكافأة", full: "المكافأة كاملة" },
    payable: "المكافأة المستحقة",
    notes: {
      employer_or_contract_end: "عند انتهاء العقد أو إنهائه من صاحب العمل تُستحق المكافأة كاملة (المادة ٨٤).",
      article_87:
        "تُستحق المكافأة كاملة إذا ترك العامل العمل لقوة قاهرة خارجة عن إرادته، أو أنهت العاملة العقد خلال ستة أشهر من عقد زواجها أو ثلاثة أشهر من وضعها (المادة ٨٧).",
      article_81: "يحتفظ العامل بحقوقه النظامية كلها إذا ترك العمل لإحدى حالات المادة ٨١، فتُستحق المكافأة كاملة.",
      article_80:
        "تجيز المادة ٨٠ لصاحب العمل فسخ العقد دون مكافأة في الحالات التي تعددها، بشرط أن يتيح للعامل الفرصة لكي يبدي أسباب معارضته للفسخ.",
      resignation: {
        none: "الاستقالة قبل إتمام سنتين من الخدمة لا تُستحق عنها مكافأة (المادة ٨٥).",
        third: "الاستقالة بعد خدمة من سنتين إلى خمس سنوات: ثلث المكافأة (المادة ٨٥).",
        two_thirds: "الاستقالة بعد خدمة تزيد على خمس سنوات ولم تبلغ عشراً: ثلثا المكافأة (المادة ٨٥).",
        full: "الاستقالة بعد عشر سنوات فأكثر: المكافأة كاملة (المادة ٨٥).",
      },
    },
    methodNote: "تُحسب أجزاء السنة بنسبتها: الشهر جزء من اثني عشر جزءاً من السنة، واليوم جزء من ثلاثين جزءاً من الشهر.",
    ctaBody: "تدير منشأة؟ أصدر فواتيرك الضريبية مع رمز QR وملف PDF من قافتر.",
    cta: "أصدر فاتورة ضريبية مجاناً",
    relatedTitle: "أدوات ذات صلة",
    related: [
      { to: "/tools/gosi-calculator", label: "حاسبة التأمينات والراتب الصافي" },
      { to: "/tools/salary-certificate", label: "خطاب تعريف بالراتب" },
    ],
    disclaimer:
      "حساب تقديري للاستئناس وليس استشارة قانونية. قافتر غير تابعة لوزارة الموارد البشرية والتنمية الاجتماعية، والمرجع هو نظام العمل وعقد العمل.",
    faqTitle: "أسئلة شائعة عن مكافأة نهاية الخدمة",
    faq: [
      {
        question: "كيف تُحسب مكافأة نهاية الخدمة في السعودية؟",
        answer:
          "وفق المادة ٨٤ من نظام العمل: أجر نصف شهر عن كل سنة من السنوات الخمس الأولى، وأجر شهر عن كل سنة من السنوات التالية، على أساس الأجر الأخير، ويستحق العامل مكافأة عن أجزاء السنة بنسبة ما قضاه منها في العمل.",
      },
      {
        question: "كم يستحق العامل إذا استقال؟",
        answer:
          "وفق المادة ٨٥: ثلث المكافأة بعد خدمة لا تقل عن سنتين متتاليتين ولا تزيد على خمس سنوات، وثلثاها إذا زادت الخدمة على خمس سنوات ولم تبلغ عشراً، والمكافأة كاملة إذا بلغت عشر سنوات فأكثر. ولا مكافأة عن استقالة قبل إتمام سنتين.",
      },
      {
        question: "متى تُستحق المكافأة كاملة مع أن العامل هو من ترك العمل؟",
        answer:
          "وفق المادة ٨٧: إذا ترك العامل العمل نتيجة قوة قاهرة خارجة عن إرادته، أو أنهت العاملة العقد خلال ستة أشهر من تاريخ عقد زواجها أو ثلاثة أشهر من تاريخ وضعها. ووفق المادة ٨١ يحتفظ العامل بحقوقه كلها إذا ترك العمل لإخلال صاحب العمل بالتزاماته في الحالات التي تعددها المادة.",
      },
      {
        question: "ما الأجر الذي تُحسب عليه المكافأة؟",
        answer:
          "الأجر الأخير. ويجيز نظام العمل في المادة ٨٦ الاتفاق على ألا تدخل في أجر المكافأة العمولات والنسب المئوية من المبيعات وما يشبهها من عناصر الأجر القابلة للزيادة والنقص. راجع عقد العمل لمعرفة ما يدخل في أجرك.",
      },
      {
        question: "متى تُدفع مكافأة نهاية الخدمة؟",
        answer:
          "وفق المادة ٨٨: يدفع صاحب العمل أجر العامل ويصفّي حقوقه خلال أسبوع على الأكثر من تاريخ انتهاء العلاقة العقدية، وخلال مدة لا تزيد على أسبوعين إذا كان العامل هو الذي أنهى العقد.",
      },
      {
        question: "هل هذه الحاسبة رسمية؟",
        answer:
          "لا. هي أداة مساعدة من قافتر تطبّق نصوص المواد ٨٤ و٨٥ و٨٧ من نظام العمل، وتحسب أجزاء السنة بالأشهر والأيام. النتيجة تقديرية، والمرجع عند الخلاف هو وزارة الموارد البشرية والتنمية الاجتماعية والمحاكم العمالية.",
      },
    ],
  },
  gosi: {
    seo: {
      title: "حاسبة التأمينات الاجتماعية والراتب الصافي | قافتر",
      description:
        "احسب خصم التأمينات الاجتماعية من راتب الموظف وحصة صاحب العمل والراتب الصافي: أدخل الأساسي وبدل السكن والجنسية، مع بيان النسب. مجاناً ودون تسجيل.",
    },
    chip: "التأمينات الاجتماعية",
    cardTitle: "حاسبة التأمينات والراتب الصافي",
    cardNote: "أجر الاشتراك هو الراتب الأساسي مع بدل السكن، بحد أعلى ٤٥٬٠٠٠ ريال شهرياً.",
    basicLabel: "الراتب الأساسي (ر.س)",
    housingLabel: "بدل السكن (ر.س)",
    otherLabel: "بدلات أخرى (ر.س)",
    amountPlaceholder: "مثال: 6000",
    otherHint: "مثل بدل النقل. تدخل في الراتب ولا تدخل في أجر الاشتراك.",
    nationalityLabel: "الجنسية",
    saudi: "سعودي",
    nonSaudi: "غير سعودي",
    schemeLabel: "أول تسجيل للموظف في التأمينات",
    legacy: "قبل ٣ يوليو ٢٠٢٤",
    newEntrant: "من ٣ يوليو ٢٠٢٤ فصاعداً",
    schemeHint: "من ليست له مدد اشتراك سابقة يخضع للنظام الجديد، وتتدرج فيه نسبة المعاشات سنوياً حتى ١١٪ على كل طرف.",
    nonSaudiNote: "غير السعودي يخضع لفرع الأخطار المهنية فقط، ويدفع اشتراكه صاحب العمل، ولا يُخصم من راتبه شيء.",
    resultsTitle: "النتيجة",
    emptyHint: "أدخل الراتب الأساسي لعرض الحساب.",
    tooLargeHint: "المبلغ كبير جداً. راجع الأرقام المدخلة.",
    contributoryWage: "أجر الاشتراك",
    cappedNote: "طُبّق الحد الأعلى لأجر الاشتراك: ٤٥٬٠٠٠ ريال شهرياً.",
    employeeTitle: "حصة الموظف (تُخصم من الراتب)",
    employerTitle: "حصة صاحب العمل",
    pension: "المعاشات",
    unemployment: "التعطل عن العمل (ساند)",
    hazards: "الأخطار المهنية",
    employeeTotal: "إجمالي خصم الموظف",
    employerTotal: "إجمالي حصة صاحب العمل",
    totalContribution: "إجمالي الاشتراك الشهري",
    gross: "إجمالي الراتب",
    net: "الراتب الصافي",
    ctaBody: "تدير منشأة؟ أصدر فواتيرك الضريبية مع رمز QR وملف PDF من قافتر.",
    cta: "أصدر فاتورة ضريبية مجاناً",
    relatedTitle: "أدوات ذات صلة",
    related: [
      { to: "/tools/salary-certificate", label: "خطاب تعريف بالراتب" },
      { to: "/tools/end-of-service-calculator", label: "حاسبة مكافأة نهاية الخدمة" },
    ],
    disclaimer:
      "حساب تقديري وليس استشارة قانونية أو مالية. قافتر غير تابعة للمؤسسة العامة للتأمينات الاجتماعية، والمرجع هو بيانات الأجور المسجلة لدى المؤسسة.",
    faqTitle: "أسئلة شائعة عن حساب التأمينات والراتب الصافي",
    faq: [
      {
        question: "كم نسبة خصم التأمينات من راتب الموظف السعودي؟",
        answer:
          "للمشترك المسجل قبل ٣ يوليو ٢٠٢٤: ٩٪ لفرع المعاشات و٠٫٧٥٪ للتعطل عن العمل (ساند)، أي ٩٫٧٥٪ من أجر الاشتراك. ويدفع صاحب العمل ٩٪ للمعاشات و٠٫٧٥٪ لساند و٢٪ للأخطار المهنية، أي ١١٫٧٥٪.",
      },
      {
        question: "ما الذي تغيّر للمشتركين الجدد؟",
        answer:
          "من ليست له مدد اشتراك سابقة على نفاذ نظام التأمينات الاجتماعية الجديد في ٣ يوليو ٢٠٢٤ ترتفع نسبة المعاشات عليه تدريجياً من ١٨٪ إلى ٢٢٪ مناصفة بينه وبين صاحب العمل: ٩٫٥٪ على كل طرف من يوليو ٢٠٢٥، ثم ١٠٪ من يوليو ٢٠٢٦، ثم ١٠٫٥٪ من يوليو ٢٠٢٧، ثم ١١٪ من يوليو ٢٠٢٨.",
      },
      {
        question: "ما هو أجر الاشتراك؟",
        answer:
          "هو الأجر الأساسي مضافاً إليه بدل السكن. وتُعد العمولة والنسبة المئوية من المبيعات أو الأرباح في حكم الأجر الأساسي. والحد الأعلى لأجر الاشتراك ٤٥٬٠٠٠ ريال شهرياً. أما البدلات الأخرى مثل بدل النقل فلا تدخل فيه.",
      },
      {
        question: "هل يُخصم شيء من راتب الموظف غير السعودي؟",
        answer:
          "لا. يطبق على غير السعودي فرع الأخطار المهنية فقط بنسبة ٢٪ من أجر الاشتراك يدفعها صاحب العمل، فلا يُخصم من راتبه شيء للتأمينات.",
      },
      {
        question: "كيف يُحسب الراتب الصافي؟",
        answer:
          "الراتب الصافي في هذه الحاسبة هو إجمالي الراتب (الأساسي مع بدل السكن والبدلات الأخرى) مطروحاً منه حصة الموظف في التأمينات. لا تشمل الحاسبة أي خصومات أخرى مثل السلف أو الغياب، ولا تراعي توقف اشتراك ساند عند بلوغ المشترك سن الستين.",
      },
      {
        question: "هل هذه الحاسبة رسمية؟",
        answer:
          "لا. هي أداة مساعدة من قافتر تطبّق النسب المنشورة في أنظمة المؤسسة العامة للتأمينات الاجتماعية. المبلغ الفعلي يعتمد على الأجر المسجل لدى المؤسسة وتاريخ تسجيل الموظف.",
      },
    ],
  },
};

const en: EmployerToolsCopy = {
  endOfService: {
    seo: {
      title: "Saudi End-of-Service Calculator (ESB) | Qaftr",
      description:
        "Calculate the end-of-service award under the Saudi Labor Law: enter the last wage, service period and reason for leaving, and see the amount with the steps.",
    },
    chip: "Labor Law · Article 84",
    cardTitle: "End-of-service calculator",
    cardNote: "Half a month's wage per year for the first five years, then one month's wage per year.",
    wageLabel: "Last monthly wage (SAR)",
    amountPlaceholder: "e.g. 8000",
    wageHint: "The last actual wage: basic plus the allowances due under the contract.",
    periodModeLabel: "Service period",
    modeDates: "By dates",
    modeDuration: "By years and months",
    startLabel: "Start date",
    endLabel: "Last working day",
    yearsLabel: "Years",
    monthsLabel: "Months",
    daysLabel: "Days",
    reasonLabel: "Reason for ending",
    reasons: {
      employer_or_contract_end: "Contract ended, ended by the employer, or by mutual agreement",
      resignation: "Resignation",
      article_87: "Left because of force majeure, or a female worker after marriage or childbirth (Article 87)",
      article_81: "Worker left for one of the Article 81 cases",
      article_80: "Dismissed by the employer for one of the Article 80 cases",
    },
    resultsTitle: "Result",
    emptyHint: "Enter the wage and the service period to calculate.",
    invalidDatesHint: "The last working day must be on or after the start date.",
    tooLargeHint: "That value is too large. Check the wage and the service period.",
    period: "Service period",
    formatPeriod: formatPeriodEn,
    firstFive: "First five years (half a month per year)",
    later: "Later years (one month per year)",
    fullAward: "Full award (Article 84)",
    shareLabel: "Payable for this reason",
    shares: { none: "No award", third: "One third", two_thirds: "Two thirds", full: "Full award" },
    payable: "Award payable",
    notes: {
      employer_or_contract_end:
        "When the contract ends or the employer ends it, the full award is due (Article 84).",
      article_87:
        "The full award is due when the worker leaves because of force majeure beyond their control, or a female worker ends the contract within six months of her marriage or three months of giving birth (Article 87).",
      article_81:
        "A worker who leaves for one of the Article 81 cases keeps all statutory rights, so the full award is due.",
      article_80:
        "Article 80 lets the employer end the contract without the award in the cases it lists, provided the worker is given the chance to state their objection.",
      resignation: {
        none: "No award is due on resignation before two years of service (Article 85).",
        third: "Resignation after two to five years of service: one third of the award (Article 85).",
        two_thirds: "Resignation after more than five and less than ten years: two thirds of the award (Article 85).",
        full: "Resignation after ten years or more: the full award (Article 85).",
      },
    },
    methodNote: "Part years are pro-rated: a month counts as one twelfth of a year and a day as one thirtieth of a month.",
    ctaBody: "Running a business? Issue your tax invoices with a QR code and PDF in Qaftr.",
    cta: "Create a free tax invoice",
    relatedTitle: "Related tools",
    related: [
      { to: "/tools/gosi-calculator", label: "GOSI and net salary calculator" },
      { to: "/tools/salary-certificate", label: "Salary certificate letter" },
    ],
    disclaimer:
      "An estimate for guidance, not legal advice. Qaftr is not affiliated with the Ministry of Human Resources and Social Development. The Labor Law and the employment contract prevail.",
    faqTitle: "End-of-service award — FAQ",
    faq: [
      {
        question: "How is the end-of-service award calculated in Saudi Arabia?",
        answer:
          "Under Article 84 of the Labor Law: half a month's wage for each of the first five years and one month's wage for each later year, based on the last wage. Part of a year is paid in proportion to the time worked.",
      },
      {
        question: "How much does a worker get on resignation?",
        answer:
          "Under Article 85: one third of the award after at least two consecutive years and up to five years, two thirds after more than five and less than ten years, and the full award after ten years or more. Nothing is due on resignation before two years.",
      },
      {
        question: "When is the full award due even though the worker left?",
        answer:
          "Under Article 87: when the worker leaves because of force majeure beyond their control, or a female worker ends the contract within six months of her marriage or three months of giving birth. Under Article 81, a worker who leaves because the employer breached its obligations in the listed cases keeps all statutory rights.",
      },
      {
        question: "Which wage is the award based on?",
        answer:
          "The last wage. Article 86 allows the parties to agree that commissions, sales percentages and similar variable parts of the wage are left out of the wage used for the award. Check the employment contract to see what counts.",
      },
      {
        question: "When must the award be paid?",
        answer:
          "Under Article 88: the employer pays the wage and settles the worker's entitlements within one week of the end of the contract, or within two weeks if the worker ended it.",
      },
      {
        question: "Is this an official calculator?",
        answer:
          "No. It is a Qaftr helper that applies Articles 84, 85 and 87 of the Labor Law and pro-rates part years by months and days. The result is an estimate. In a dispute, the ministry and the labor courts decide.",
      },
    ],
  },
  gosi: {
    seo: {
      title: "GOSI Calculator Saudi Arabia — Net Salary | Qaftr",
      description:
        "Calculate the GOSI deduction, the employer contribution and the net salary: enter basic salary, housing allowance and nationality, with the rates shown.",
    },
    chip: "Social insurance (GOSI)",
    cardTitle: "GOSI and net salary calculator",
    cardNote: "The contributory wage is basic salary plus housing allowance, capped at SAR 45,000 a month.",
    basicLabel: "Basic salary (SAR)",
    housingLabel: "Housing allowance (SAR)",
    otherLabel: "Other allowances (SAR)",
    amountPlaceholder: "e.g. 6000",
    otherHint: "Such as transport. Part of the salary, not of the contributory wage.",
    nationalityLabel: "Nationality",
    saudi: "Saudi",
    nonSaudi: "Non-Saudi",
    schemeLabel: "First registered with GOSI",
    legacy: "Before 3 July 2024",
    newEntrant: "On or after 3 July 2024",
    schemeHint:
      "An employee with no earlier contribution periods is under the new law, where the pension rate steps up each year to 11% a side.",
    nonSaudiNote:
      "A non-Saudi is covered by occupational hazards only, paid by the employer. Nothing is deducted from the salary.",
    resultsTitle: "Result",
    emptyHint: "Enter the basic salary to calculate.",
    tooLargeHint: "That amount is too large. Check the figures.",
    contributoryWage: "Contributory wage",
    cappedNote: "The maximum contributory wage was applied: SAR 45,000 a month.",
    employeeTitle: "Employee share (deducted from salary)",
    employerTitle: "Employer share",
    pension: "Pension (annuities)",
    unemployment: "Unemployment insurance (SANED)",
    hazards: "Occupational hazards",
    employeeTotal: "Total employee deduction",
    employerTotal: "Total employer contribution",
    totalContribution: "Total monthly contribution",
    gross: "Gross salary",
    net: "Net salary",
    ctaBody: "Running a business? Issue your tax invoices with a QR code and PDF in Qaftr.",
    cta: "Create a free tax invoice",
    relatedTitle: "Related tools",
    related: [
      { to: "/tools/salary-certificate", label: "Salary certificate letter" },
      { to: "/tools/end-of-service-calculator", label: "End-of-service calculator" },
    ],
    disclaimer:
      "An estimate, not legal or financial advice. Qaftr is not affiliated with the General Organization for Social Insurance (GOSI). The wage registered with GOSI prevails.",
    faqTitle: "GOSI and net salary — FAQ",
    faq: [
      {
        question: "How much GOSI is deducted from a Saudi employee's salary?",
        answer:
          "For a contributor registered before 3 July 2024: 9% for pensions and 0.75% for unemployment insurance (SANED), 9.75% of the contributory wage in total. The employer pays 9% for pensions, 0.75% for SANED and 2% for occupational hazards, 11.75% in total.",
      },
      {
        question: "What changed for new entrants?",
        answer:
          "For anyone with no contribution periods before the new Social Insurance Law took effect on 3 July 2024, the pension rate rises in steps from 18% to 22%, split equally with the employer: 9.5% a side from July 2025, 10% from July 2026, 10.5% from July 2027 and 11% from July 2028.",
      },
      {
        question: "What is the contributory wage?",
        answer:
          "Basic wage plus housing allowance. Commission and a percentage of sales or profits count as basic wage. The maximum contributory wage is SAR 45,000 a month. Other allowances, such as transport, are not included.",
      },
      {
        question: "Is anything deducted from a non-Saudi employee?",
        answer:
          "No. Only the occupational hazards branch applies to non-Saudis, at 2% of the contributory wage paid by the employer, so nothing is deducted from the salary for GOSI.",
      },
      {
        question: "How is the net salary calculated?",
        answer:
          "Net salary here is the gross salary (basic, housing and other allowances) minus the employee's GOSI share. The calculator does not include other deductions such as advances or absence, and it does not stop the SANED contribution at age sixty.",
      },
      {
        question: "Is this an official calculator?",
        answer:
          "No. It is a Qaftr helper that applies the rates published in GOSI's laws and regulations. The actual amount depends on the wage registered with GOSI and the employee's registration date.",
      },
    ],
  },
};

export function getEmployerToolsCopy(lang: MarketingLang): EmployerToolsCopy {
  return lang === "en" ? en : ar;
}

/** Basis points as a percentage: 975 → "9.75%" / "٩٫٧٥٪". */
export function formatRate(bp: number, lang: MarketingLang): string {
  const text = String(bp / 100);
  return lang === "en" ? `${text}%` : `${toArabicIndic(text)}٪`;
}
