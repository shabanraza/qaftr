import { GUIDE_SLUGS, getGuide } from '#/lib/guides/content'
import type { GuideSlug } from '#/lib/guides/content'
import type { MarketingLang } from './lang'
import type { SeoLandingSlug } from './seo-landing-pages'
import { seoLandingSlugs } from './seo-landing-pages'

/**
 * Home page sections below the hero. Kept out of t(lang).home so the Phase 1
 * H1 rule keeps covering the hero only; everything here that mentions Phase 2
 * says "private beta" (copy-positioning.test.ts).
 */
export type ResourceItem = { href: string; label: string; group: 'guides' | 'solutions' | 'tools' }

const SOLUTION_LABELS: Record<MarketingLang, Record<SeoLandingSlug, string>> = {
  en: {
    'invoicing-software-saudi-arabia': 'Invoicing software for Saudi SMEs',
    'e-invoicing-software-comparison-saudi-arabia': 'E-invoicing software compared',
    'e-invoicing-saudi-arabia': 'E-invoicing in Saudi Arabia',
    'zatca-invoice-generator': 'ZATCA invoice with QR code',
    'small-business-invoicing-saudi-arabia': 'Invoicing for small businesses',
  },
  ar: {
    'invoicing-software-saudi-arabia': 'برنامج فواتير للمنشآت في السعودية',
    'e-invoicing-software-comparison-saudi-arabia': 'مقارنة برامج الفوترة الإلكترونية',
    'e-invoicing-saudi-arabia': 'الفوترة الإلكترونية في السعودية',
    'zatca-invoice-generator': 'فاتورة زاتكا مع رمز QR',
    'small-business-invoicing-saudi-arabia': 'فواتير المنشآت الصغيرة',
  },
}

const GUIDE_LABELS: Record<MarketingLang, Record<GuideSlug, string>> = {
  en: {
    'saudi-tax-invoice-requirements': 'Tax invoice requirements',
    'tax-invoice-vs-simplified-invoice': 'Standard vs simplified tax invoice',
  },
  ar: {
    'saudi-tax-invoice-requirements': 'متطلبات الفاتورة الضريبية',
    'tax-invoice-vs-simplified-invoice': 'الفرق بين الفاتورة الضريبية والمبسطة',
  },
}

function resources(lang: MarketingLang): ResourceItem[] {
  const ar = lang === 'ar'
  return [
    { href: '/guides', label: ar ? 'كل الأدلة' : 'All guides', group: 'guides' },
    { href: '/guides/zatca-wave-25', label: ar ? 'دليل الموجة ٢٥ من زاتكا' : 'ZATCA Wave 25 guide', group: 'guides' },
    ...GUIDE_SLUGS.map((slug) => ({
      href: `/guides/${slug}`,
      label: GUIDE_LABELS[lang][slug] ?? getGuide(slug, lang).breadcrumb,
      group: 'guides' as const,
    })),
    ...seoLandingSlugs.map((slug) => ({ href: `/${slug}`, label: SOLUTION_LABELS[lang][slug], group: 'solutions' as const })),
    { href: '/tools/fatora', label: ar ? 'أداة الفاتورة الضريبية' : 'Tax invoice tool', group: 'tools' },
    { href: '/tools/zatca-wave-checker', label: ar ? 'هل منشأتك ضمن الموجة ٢٥؟' : 'Wave 25 checker', group: 'tools' },
    { href: '/tools/vat-calculator', label: ar ? 'حاسبة ضريبة القيمة المضافة' : 'VAT calculator', group: 'tools' },
    { href: '/tools/zatca-qr', label: ar ? 'فاحص رمز QR' : 'ZATCA QR checker', group: 'tools' },
    { href: '/tools/credit-note', label: ar ? 'الإشعار الدائن' : 'Credit note', group: 'tools' },
    { href: '/tools', label: ar ? 'كل الأدوات المجانية' : 'All free tools', group: 'tools' },
  ]
}

const en = {
  demo: {
    title: 'Make an invoice now',
    hint: 'Nothing is saved until you create an account.',
    secondaryCta: 'Create a free account',
    signedInHint: 'Download the PDF or save it to your invoices.',
  },
  sample: {
    label: 'Sample invoice made with Qaftr',
    typeLabel: 'Who is the invoice for?',
    types: { standard: 'A company', simplified: 'A consumer' },
    seller: { name: 'Example Cooling Est.', address: 'Al Olaya, Riyadh' },
    buyer: { name: 'Example Contracting Co.', address: 'Al Malaz, Riyadh' },
    items: { standard: ['Split AC installation', 'Yearly maintenance contract'], simplified: ['Split AC cleaning', 'Gas refill'] },
  },
  phases: {
    title: 'Phase 1 works today. Phase 2 is in private beta.',
    subtitle: 'E-invoicing in Saudi Arabia has two phases. Check which one your business is in before you choose software.',
    one: {
      status: 'Available now',
      body: 'Issue and store invoices electronically. Every simplified tax invoice carries the QR code.',
      points: ['Tax invoices and simplified tax invoices', 'Arabic on every invoice, with English beside it', 'Credit and debit notes that cite the original invoice'],
      href: '/guides/saudi-tax-invoice-requirements',
      linkLabel: 'Tax invoice requirements',
    },
    two: {
      name: 'ZATCA Phase 2 (Integration)',
      status: 'Private beta',
      body: 'Your software connects to the FATOORA platform. We are testing signing, clearance and reporting with a small group of businesses on ZATCA’s simulation environment. Until it opens, Qaftr issues Phase 1 invoices.',
      wave: 'Wave 25 includes businesses with VAT-subject revenue above SAR 187,500 in any year from 2022 to 2025. They must connect by 1 February 2027.',
      source: 'ZATCA announcement',
      cta: 'Check your wave',
      emailLead: 'For early access, email',
    },
    disclaimer: 'Qaftr is an independent product. It is not affiliated with ZATCA.',
  },
  features: {
    title: 'See who has paid and who has not',
    subtitle: 'A free account keeps your invoices, customers and quotes together.',
    windowLabel: 'The Qaftr dashboard with sample invoices',
    window: {
      month: 'This month', awaiting: 'Awaiting collection', paid: 'Collected',
      invoices: (n: string) => `${n} invoices`, unpaid: (n: string) => `${n} unpaid`, paidCount: (n: string) => `${n} paid`,
      followUps: 'Follow up today', invoice: 'Invoice', customer: 'Customer', dueText: ['10 days late', 'Due today', 'Due in 3 days'], amount: 'Amount', status: 'Status',
    },
    customers: ['Example Contracting Co.', 'Example Hotel', 'Example Clinic', 'Example Trading Est.'],
    list: [
      { id: 'reminders', title: 'Remind on WhatsApp', body: 'Open a ready message with the invoice number and amount.' },
      { id: 'quotes', title: 'Turn a quote into an invoice', body: 'Send the quote first, then convert it when the customer accepts.' },
      { id: 'notes', title: 'Correct an invoice properly', body: 'Issue a credit or debit note linked to the original invoice.' },
      { id: 'payment', title: 'Put your IBAN on the invoice', body: 'Add bank details, a due date and the customer’s PO number.' },
      { id: 'accountant', title: 'Give your accountant access', body: 'Read-only invoices, monthly VAT totals and CSV files.' },
    ],
  },
  comparisonCta: 'See the full comparison',
  resourcesTitle: 'Free tools, no account',
  groups: { guides: 'Guides', solutions: 'Solutions', tools: 'Free tools' },
  faqTitle: 'Questions businesses ask',
  faq: [
    {
      question: 'Is Qaftr free?',
      answer: 'Yes. The free plan lets you issue invoices with the QR code and save 3 invoices a month. Pro costs SAR 39 a month (or SAR 349 a year) for unlimited invoices.',
    },
    {
      question: 'Do I need an account to try it?',
      answer: 'No. Create and download your first invoice from this page without signing up. An account is only needed to save invoices and customers.',
    },
    {
      question: 'Does Qaftr support ZATCA Phase 2?',
      answer:
        "Phase 2 support in Qaftr is in private beta. Qaftr already signs invoices, sends them to ZATCA for clearance or reporting and prints the Phase 2 QR code; we are testing it with a small group of businesses on ZATCA's simulation environment before opening it to everyone. If you are in Wave 25, email support@qaftr.com to join the early-access list; until it opens, Qaftr issues Phase 1 invoices.",
    },
    {
      question: 'Can I issue both standard (B2B) and simplified (B2C) tax invoices?',
      answer: 'Yes. Choose the invoice type at the top of the form. A standard tax invoice asks for the buyer’s name and VAT number; a simplified tax invoice carries the QR code.',
    },
    {
      question: 'Is Qaftr accounting software?',
      answer: 'No. Qaftr does invoicing only: tax invoices, credit and debit notes, customers and monthly totals. Your accountant can take the CSV export into their own system.',
    },
    {
      question: 'Can I send invoices on WhatsApp?',
      answer: 'Yes. Download the PDF, then open WhatsApp from the invoice with its number and total already written, and attach the file.',
    },
  ],
}

const ar: typeof en = {
  demo: {
    title: 'أصدر فاتورة الآن',
    hint: 'لا يُحفظ شيء حتى تُنشئ حساباً.',
    secondaryCta: 'أنشئ حساباً مجانياً',
    signedInHint: 'نزّل ملف PDF أو احفظه في فواتيرك.',
  },
  sample: {
    label: 'نموذج فاتورة صادرة من قافتر',
    typeLabel: 'لمن الفاتورة؟',
    types: { standard: 'لشركة', simplified: 'لفرد' },
    seller: { name: 'مؤسسة مثال للتبريد', address: 'العليا، الرياض' },
    buyer: { name: 'شركة مثال للمقاولات', address: 'الملز، الرياض' },
    items: { standard: ['تركيب مكيف سبليت', 'عقد صيانة سنوي'], simplified: ['تنظيف مكيف سبليت', 'تعبئة غاز'] },
  },
  phases: {
    title: 'المرحلة الأولى متاحة، والثانية تجريبية خاصة',
    subtitle: 'للفوترة الإلكترونية في السعودية مرحلتان. اعرف مرحلة منشأتك قبل اختيار البرنامج.',
    one: {
      status: 'متاحة الآن',
      body: 'إصدار الفواتير وحفظها إلكترونياً، مع رمز QR على كل فاتورة ضريبية مبسطة.',
      points: ['فواتير ضريبية وفواتير ضريبية مبسطة', 'العربية على كل فاتورة، وبجانبها الإنجليزية', 'إشعارات دائن ومدين تذكر الفاتورة الأصلية'],
      href: '/guides/saudi-tax-invoice-requirements',
      linkLabel: 'متطلبات الفاتورة الضريبية',
    },
    two: {
      name: 'زاتكا · مرحلة الربط والتكامل (المرحلة الثانية)',
      status: 'تجريبية خاصة',
      body: 'يرتبط برنامجك بمنصة فاتورة. نختبر التوقيع والاعتماد والإبلاغ مع عدد محدود من المنشآت على بيئة المحاكاة لدى زاتكا. وحتى الإتاحة يُصدر قافتر فواتير وفق المرحلة الأولى.',
      wave: 'تشمل الموجة ٢٥ المنشآت التي تجاوزت إيراداتها الخاضعة للضريبة ١٨٧٬٥٠٠ ريال في أي سنة من ٢٠٢٢ إلى ٢٠٢٥، وآخر موعد لربطها ١ فبراير ٢٠٢٧.',
      source: 'إعلان زاتكا',
      cta: 'اعرف موجة منشأتك',
      emailLead: 'للوصول المبكر راسلنا على',
    },
    disclaimer: 'قافتر منتج مستقل، ولا يتبع هيئة الزكاة والضريبة والجمارك.',
  },
  features: {
    title: 'اعرف من دفع ومن لم يدفع',
    subtitle: 'يجمع الحساب المجاني فواتيرك وعملاءك وعروض أسعارك في مكان واحد.',
    windowLabel: 'لوحة التحكم في قافتر مع فواتير نموذجية',
    window: {
      month: 'إجمالي هذا الشهر', awaiting: 'بانتظار التحصيل', paid: 'تم تحصيله',
      invoices: (n: string) => `${n} فواتير`, unpaid: (n: string) => `${n} غير مدفوعة`, paidCount: (n: string) => `${n} مدفوعة`,
      followUps: 'المتابعة اليوم', invoice: 'الفاتورة', customer: 'العميل', dueText: ['متأخرة ١٠ أيام', 'تستحق اليوم', 'تستحق خلال ٣ أيام'], amount: 'المبلغ', status: 'الحالة',
    },
    customers: ['شركة مثال للمقاولات', 'فندق مثال', 'عيادة مثال', 'مؤسسة مثال التجارية'],
    list: [
      { id: 'reminders', title: 'ذكّر عميلك عبر واتساب', body: 'افتح رسالة جاهزة فيها رقم الفاتورة ومبلغها.' },
      { id: 'quotes', title: 'حوّل عرض السعر إلى فاتورة', body: 'أرسل العرض أولاً، ثم حوّله عند موافقة العميل.' },
      { id: 'notes', title: 'صحّح الفاتورة بالطريقة الصحيحة', body: 'أصدر إشعاراً دائناً أو مديناً مرتبطاً بالفاتورة الأصلية.' },
      { id: 'payment', title: 'أضف الآيبان إلى الفاتورة', body: 'مع بيانات البنك وتاريخ الاستحقاق ورقم أمر الشراء.' },
      { id: 'accountant', title: 'أعطِ محاسبك صلاحية الاطلاع', body: 'يرى الفواتير وإجماليات الضريبة الشهرية وينزّل ملفات CSV.' },
    ],
  },
  comparisonCta: 'اطّلع على المقارنة كاملة',
  resourcesTitle: 'أدوات مجانية بلا حساب',
  groups: { guides: 'الأدلة', solutions: 'الحلول', tools: 'أدوات مجانية' },
  faqTitle: 'أسئلة تطرحها المنشآت',
  faq: [
    {
      question: 'هل قافتر مجاني؟',
      answer: 'نعم. تتيح الخطة المجانية إصدار الفواتير مع رمز QR وحفظ ٣ فواتير شهرياً. وخطة برو بـ ٣٩ ريالاً شهرياً (أو ٣٤٩ ريالاً سنوياً) لفواتير غير محدودة.',
    },
    {
      question: 'هل أحتاج إلى حساب للتجربة؟',
      answer: 'لا. أصدر فاتورتك الأولى ونزّلها من هذه الصفحة بدون تسجيل، ولا تحتاج إلى حساب إلا لحفظ الفواتير والعملاء.',
    },
    {
      question: 'هل يدعم قافتر المرحلة الثانية من زاتكا؟',
      answer:
        'دعم المرحلة الثانية في قافتر في مرحلة تجريبية خاصة. يوقّع قافتر الفواتير ويرسلها إلى زاتكا للاعتماد أو الإبلاغ ويطبع رمز QR للمرحلة الثانية، ونختبره حالياً مع عدد محدود من المنشآت على بيئة المحاكاة لدى زاتكا قبل إتاحته للجميع. إذا كانت منشأتك ضمن الموجة ٢٥ فراسلنا على support@qaftr.com للانضمام إلى قائمة الوصول المبكر، وحتى الإتاحة يُصدر قافتر فواتير وفق المرحلة الأولى.',
    },
    {
      question: 'هل يمكن إصدار الفاتورة الضريبية (للشركات) والمبسطة (للأفراد)؟',
      answer: 'نعم. اختر نوع الفاتورة أعلى النموذج؛ تطلب الفاتورة الضريبية اسم المشتري ورقمه الضريبي، وتحمل الفاتورة المبسطة رمز QR.',
    },
    {
      question: 'هل قافتر برنامج محاسبة؟',
      answer: 'لا. قافتر للفوترة فقط: الفواتير الضريبية، وإشعارات الدائن والمدين، والعملاء، والإجماليات الشهرية. ويمكن لمحاسبك نقل ملف CSV إلى نظامه.',
    },
    {
      question: 'هل يمكن إرسال الفواتير عبر واتساب؟',
      answer: 'نعم. نزّل ملف PDF، ثم افتح واتساب من الفاتورة برسالة جاهزة فيها رقمها وإجماليها، وأرفق الملف.',
    },
  ],
}

export function getHomeContent(lang: MarketingLang) {
  const c = lang === 'ar' ? ar : en
  return { ...c, resources: { title: c.resourcesTitle, items: resources(lang) } }
}

/** Tools shown on the home page: the ones a small business needs next to its invoices. */
export const HOME_TOOLS = ['zatca-wave-checker', 'quotation', 'vat-calculator', 'zatca-qr', 'gosi-calculator', 'end-of-service-calculator'] as const

export type FooterColumn = { title: string; links: Array<{ href: string; label: string }> }

/** Footer link columns: every page links to the guides, SEO pages and tools. */
export function getFooterColumns(lang: MarketingLang): FooterColumn[] {
  const items = resources(lang)
  const groups = (lang === 'ar' ? ar : en).groups
  return (['guides', 'solutions', 'tools'] as const).map((g) => ({
    title: groups[g],
    links: items.filter((i) => i.group === g).map(({ href, label }) => ({ href, label })),
  }))
}
