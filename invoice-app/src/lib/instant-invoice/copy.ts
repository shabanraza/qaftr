import { toArabicIndic } from "#/lib/sa/format";
import type { MarketingLang } from "#/lib/marketing/lang";
import type {
  InstantInvoiceCheckKey,
  InstantInvoiceDraft,
  SaudiInvoiceType,
} from "@zatca/shared";

type InstantInvoiceCopy = {
  disclaimer: string;
  privacyNote: string;
  sellerName: string;
  sellerNamePh: string;
  vatPh: string;
  sellerVat: string;
  sellerAddress: string;
  sellerAddressPh: string;
  clientName: string;
  clientNameOptional: string;
  clientVatRequired: string;
  clientAddress: string;
  clientAddressPh: string;
  cashCustomer: string;
  supplyDate: string;
  supplyAfterIssue: string;
  result: {
    title: string;
    body: string;
    cta: string;
    dismiss: string;
    newInvoice: string;
    /** After WhatsApp opens: the message has no file in it. */
    sharedTitle: string;
    sharedBody: string;
    /** Shown instead of the sign-up pitch when the user is signed in. */
    signedInBody: string;
    signedInCta: string;
  };
  sheet: {
    label: string;
    typeLabel: string;
    types: Record<SaudiInvoiceType, string>;
    number: string;
    dueDate: string;
    itemPh: string;
    addBuyer: string;
    addDueDate: string;
    addSupplyDate: string;
    addNote: string;
    qrHint: string;
    /** Before the list of fields still empty. */
    left: string;
    leftNames: Record<InstantInvoiceCheckKey, string>;
    /** Above an invoice that has already left the page. */
    sent: string;
    remembered: string;
    clear: string;
  };
  actionsBarLabel: string;
  totalShort: string;
  itemDescription: string;
  itemQty: string;
  itemPrice: string;
  itemN: (n: number) => string;
  addItem: string;
  removeItem: string;
  notes: string;
  qrLabel: string;
  downloadPdf: string;
  whatsapp: string;
  save: string;
  /** Why a business connected to ZATCA cannot hand the invoice out yet. */
  clearFirst: string;
  heroCta: string;
  errors: Record<string, string>;
  auth: {
    title: string;
    body: string;
    name: string;
    email: string;
    password: string;
    signUp: string;
    signIn: string;
    haveAccount: string;
    noAccount: string;
    continueWithout: string;
    saving: string;
    forgot: string;
    forgotTitle: string;
    forgotBody: string;
    sendLink: string;
    sending: string;
    forgotSent: string;
    backToSignIn: string;
  };
  saved: {
    title: string;
    view: string;
    list: string;
  };
};

const ar: InstantInvoiceCopy = {
  disclaimer:
    "قافتر أداة مساعدة للفوترة، وغير تابع لهيئة الزكاة والضريبة والجمارك (زاتكا).",
  privacyNote: "لا نحفظ بياناتك على خوادمنا حتى تنشئ حساباً.",
  sellerName: "الاسم التجاري",
  sellerNamePh: "اسم منشأتك",
  vatPh: "١٥ رقماً",
  sellerVat: "الرقم الضريبي",
  sellerAddress: "العنوان",
  sellerAddressPh: "المدينة، الحي، الشارع",
  clientName: "اسم المشتري",
  clientNameOptional: "اسم المشتري (اختياري)",
  clientVatRequired: "الرقم الضريبي للمشتري",
  clientAddress: "عنوان المشتري",
  clientAddressPh: "المدينة، الحي، الشارع",
  cashCustomer: "عميل نقدي",
  supplyDate: "تاريخ التوريد (اختياري)",
  supplyAfterIssue: "تاريخ التوريد بعد تاريخ الإصدار (اليوم). تأكد من صحته.",
  result: {
    title: "تم تنزيل الفاتورة",
    body: "احفظ عملاءك وأصدر فواتير متتالية من مكان واحد — أنشئ حساباً مجاناً.",
    cta: "أنشئ حساباً مجاناً",
    signedInBody: "احفظها في فواتيرك لتبقى مع عملائك وتُصدر الفاتورة التالية بالتسلسل.",
    signedInCta: "احفظ في فواتيري",
    dismiss: "إخفاء",
    newInvoice: "فاتورة جديدة",
    sharedTitle: "رسالة واتساب جاهزة",
    sharedBody: "نزّل ملف PDF وأرفقه في المحادثة.",
  },
  sheet: {
    label: "فاتورتك",
    typeLabel: "لمن الفاتورة؟",
    types: { standard: "شركة", simplified: "فرد" },
    number: "رقم الفاتورة",
    dueDate: "تاريخ الاستحقاق (اختياري)",
    itemPh: "ماذا بعت؟",
    addBuyer: "إضافة اسم المشتري",
    addDueDate: "إضافة تاريخ الاستحقاق",
    addSupplyDate: "إضافة تاريخ التوريد",
    addNote: "إضافة ملاحظة",
    qrHint: "يظهر رمز QR هنا عند اكتمال الفاتورة",
    left: "بقي:",
    leftNames: {
      sellerName: "الاسم التجاري",
      sellerVat: "الرقم الضريبي",
      sellerAddress: "العنوان",
      clientName: "اسم المشتري",
      clientVat: "الرقم الضريبي للمشتري",
      clientAddress: "عنوان المشتري",
      lineItems: "بند وسعره",
    },
    sent: "نُزّلت هذه الفاتورة أو شُوركت، والتعديلات تبقى على الرقم والتاريخ نفسيهما.",
    remembered: "بيانات منشأتك محفوظة على هذا الجهاز.",
    clear: "مسح",
  },
  actionsBarLabel: "إجراءات الفاتورة",
  totalShort: "الإجمالي شامل الضريبة",
  itemDescription: "الوصف",
  itemQty: "الكمية",
  itemPrice: "سعر الوحدة",
  itemN: (n) => `بند ${toArabicIndic(String(n))}`,
  addItem: "إضافة بند",
  removeItem: "حذف",
  notes: "ملاحظات (اختياري)",
  qrLabel: "رمز الاستجابة السريعة",
  downloadPdf: "تنزيل PDF",
  whatsapp: "واتساب",
  save: "حفظ الفاتورة",
  clearFirst: "يمكنك تنزيل الفاتورة بعد حفظها واعتماد الهيئة لها.",
  heroCta: "أصدر فاتورتك الأولى مجاناً",
  errors: {
    SELLER_NAME_REQUIRED: "أدخل الاسم التجاري",
    SELLER_VAT_REQUIRED: "أدخل الرقم الضريبي",
    SELLER_VAT_INVALID: "يجب أن يتكوّن الرقم الضريبي من ١٥ رقماً يبدأ بـ ٣ وينتهي بـ ٣",
    CLIENT_NAME_REQUIRED: "أدخل اسم المشتري",
    CLIENT_VAT_INVALID: "الرقم الضريبي للمشتري غير صحيح (١٥ رقماً يبدأ بـ ٣ وينتهي بـ ٣)",
    SELLER_ADDRESS_REQUIRED: "أدخل عنوان البائع",
    SUPPLY_DATE_INVALID: "أدخل تاريخ توريد صحيحاً",
    CLIENT_ADDRESS_REQUIRED: "أدخل عنوان المشتري",
    CLIENT_VAT_REQUIRED: "أدخل الرقم الضريبي للمشتري",
    CLIENT_VAT_INVALID_LENGTH: "يجب أن يتكوّن الرقم الضريبي للمشتري من ١٥ رقماً",
    CLIENT_VAT_INVALID_START: "يجب أن يبدأ الرقم الضريبي للمشتري بالرقم ٣",
    CLIENT_VAT_INVALID_END: "يجب أن ينتهي الرقم الضريبي للمشتري بالرقم ٣",
    LINE_ITEMS_REQUIRED: "أضف بنداً واحداً على الأقل",
    LINE_DESCRIPTION_REQUIRED: "أدخل وصف البند",
    LINE_PRICE_REQUIRED: "أدخل سعر البند",
    LINE_PRICE_DECIMALS: "اكتب السعر بمنزلتين عشريتين كحد أقصى، مثل ١٫٢٥",
    LINE_AMOUNT_INVALID: "اكتب الرقم هكذا: ١٬٥٠٠٫٥٠",
    LINE_QTY_INVALID: "أدخل كمية أكبر من صفر",
    QR_GENERATION_FAILED: "تعذّر إنشاء رمز QR. تحقّق من الرقم الضريبي",
    PDF_EXPORT_FAILED: "تعذّر تصدير PDF. حاول مرة أخرى",
    PDF_LOAD_FAILED: "تعذّر تنزيل PDF. تحقّق من اتصالك بالإنترنت، ثم حدّث الصفحة وحاول مرة أخرى.",
    PDF_RENDER_EMPTY: "تعذّر تصدير PDF لأن المحتوى فارغ",
    PDF_RENDER_TIMEOUT: "استغرق تصدير PDF وقتاً طويلاً. حاول مرة أخرى",
    FREE_INVOICE_LIMIT: "بلغت حد الخطة المجانية (٣ فواتير شهرياً). رقِّ اشتراكك إلى برو.",
    INTERNAL_ERROR: "حدث خطأ. حاول مرة أخرى",
  },
  auth: {
    title: "أنشئ حساباً مجانياً لحفظ فاتورتك",
    body: "نزّل PDF الآن دون حساب، أو أنشئ حساباً لحفظ عملائك وإدارة فواتير منشأتك.",
    name: "الاسم",
    email: "البريد الإلكتروني",
    password: "كلمة المرور",
    signUp: "إنشاء حساب",
    signIn: "تسجيل الدخول",
    haveAccount: "لديك حساب؟",
    noAccount: "ليس لديك حساب؟",
    continueWithout: "متابعة بدون حفظ",
    saving: "جارٍ الحفظ…",
    forgot: "نسيت كلمة المرور؟",
    forgotTitle: "تعيين كلمة مرور جديدة",
    forgotBody: "اكتب بريدك الإلكتروني وسنرسل لك رابطاً لتعيين كلمة مرور جديدة.",
    sendLink: "إرسال رابط التعيين",
    sending: "جارٍ الإرسال…",
    forgotSent: "إذا كان هذا البريد مسجلاً لدينا، أرسلنا إليه رابطاً لتعيين كلمة مرور جديدة.",
    backToSignIn: "العودة إلى تسجيل الدخول",
  },
  saved: {
    title: "تم حفظ الفاتورة",
    view: "عرض الفاتورة",
    list: "فواتيري",
  },
};

const en: InstantInvoiceCopy = {
  disclaimer:
    "Qaftr is an invoicing helper tool and is not affiliated with ZATCA (Zakat, Tax and Customs Authority).",
  privacyNote: "We do not store your data on our servers until you sign up.",
  sellerName: "Trade name",
  sellerNamePh: "Your business name",
  vatPh: "15 digits",
  sellerVat: "VAT number",
  sellerAddress: "Address",
  sellerAddressPh: "City, district, street",
  clientName: "Buyer name",
  clientNameOptional: "Buyer name (optional)",
  clientVatRequired: "Buyer VAT number",
  clientAddress: "Buyer address",
  clientAddressPh: "City, district, street",
  cashCustomer: "Cash customer",
  supplyDate: "Supply date (optional)",
  supplyAfterIssue: "The supply date is after the issue date (today). Check it is correct.",
  result: {
    title: "Invoice downloaded",
    body: "Save your customers and issue invoices in sequence from one place — create a free account.",
    cta: "Create a free account",
    signedInBody: "Save it to your invoices to keep it with your customers and issue the next one in sequence.",
    signedInCta: "Save to my invoices",
    dismiss: "Dismiss",
    newInvoice: "New invoice",
    sharedTitle: "WhatsApp message ready",
    sharedBody: "Download the PDF and attach it in the chat.",
  },
  sheet: {
    label: "Your invoice",
    typeLabel: "Who is the invoice for?",
    types: { standard: "Company", simplified: "Consumer" },
    number: "Invoice number",
    dueDate: "Due date (optional)",
    itemPh: "What did you sell?",
    addBuyer: "Add buyer name",
    addDueDate: "Add due date",
    addSupplyDate: "Add supply date",
    addNote: "Add note",
    qrHint: "The QR code appears here when the invoice is complete",
    left: "Still needed:",
    leftNames: {
      sellerName: "Trade name",
      sellerVat: "VAT number",
      sellerAddress: "Address",
      clientName: "Buyer name",
      clientVat: "Buyer VAT number",
      clientAddress: "Buyer address",
      lineItems: "Item and price",
    },
    sent: "This invoice has been downloaded or shared. Changes keep its number and date.",
    remembered: "Your business details are remembered on this device.",
    clear: "Clear",
  },
  actionsBarLabel: "Invoice actions",
  totalShort: "Total incl. VAT",
  itemDescription: "Description",
  itemQty: "Qty",
  itemPrice: "Unit price",
  itemN: (n) => `Item ${n}`,
  addItem: "Add line item",
  removeItem: "Remove",
  notes: "Notes (optional)",
  qrLabel: "QR code",
  downloadPdf: "Download PDF",
  whatsapp: "WhatsApp",
  save: "Save invoice",
  clearFirst: "You can download this invoice once it is saved and ZATCA has cleared it.",
  heroCta: "Create your first invoice free",
  errors: {
    SELLER_NAME_REQUIRED: "Enter your trade name",
    SELLER_VAT_REQUIRED: "Enter your VAT number",
    SELLER_VAT_INVALID: "The VAT number must be 15 digits, starting and ending with 3",
    CLIENT_NAME_REQUIRED: "Enter the buyer name",
    CLIENT_VAT_INVALID: "The buyer VAT number is not valid (15 digits, starts and ends with 3)",
    SELLER_ADDRESS_REQUIRED: "Enter the seller address",
    SUPPLY_DATE_INVALID: "Enter a valid supply date",
    CLIENT_ADDRESS_REQUIRED: "Enter the buyer address",
    CLIENT_VAT_REQUIRED: "Enter the buyer VAT number",
    CLIENT_VAT_INVALID_LENGTH: "The buyer VAT number must be 15 digits",
    CLIENT_VAT_INVALID_START: "The buyer VAT number must start with 3",
    CLIENT_VAT_INVALID_END: "The buyer VAT number must end with 3",
    LINE_ITEMS_REQUIRED: "Add at least one line item",
    LINE_DESCRIPTION_REQUIRED: "Enter item description",
    LINE_PRICE_REQUIRED: "Enter item price",
    LINE_PRICE_DECIMALS: "Use at most 2 decimals in the price, like 1.25",
    LINE_AMOUNT_INVALID: "Write the number like 1,500.50",
    LINE_QTY_INVALID: "Enter a quantity greater than zero",
    QR_GENERATION_FAILED: "Could not generate QR code — check your VAT number",
    PDF_EXPORT_FAILED: "PDF export failed — please try again",
    PDF_LOAD_FAILED: "Couldn't download the PDF. Check your connection, then refresh the page and try again.",
    PDF_RENDER_EMPTY: "PDF export failed — empty content",
    PDF_RENDER_TIMEOUT: "PDF export timed out — please try again",
    FREE_INVOICE_LIMIT: "You have reached the free plan limit (3 invoices a month). Upgrade to Pro.",
    INTERNAL_ERROR: "Something went wrong — please try again",
  },
  auth: {
    title: "Sign up free to save your invoice",
    body: "Download the PDF without an account, or create one to save customers and manage your business invoices.",
    name: "Name",
    email: "Email",
    password: "Password",
    signUp: "Create account",
    signIn: "Sign in",
    haveAccount: "Already have an account?",
    noAccount: "Don't have an account?",
    continueWithout: "Continue without saving",
    saving: "Saving…",
    forgot: "Forgot password?",
    forgotTitle: "Set a new password",
    forgotBody: "Enter your email and we'll send you a link to set a new password.",
    sendLink: "Send reset link",
    sending: "Sending…",
    forgotSent: "If this email has an account, we've sent it a link to set a new password.",
    backToSignIn: "Back to sign in",
  },
  saved: {
    title: "Invoice saved",
    view: "View invoice",
    list: "My invoices",
  },
};

export function getInstantInvoiceCopy(lang: MarketingLang): InstantInvoiceCopy {
  return lang === "en" ? en : ar;
}

/** @deprecated use getInstantInvoiceCopy(lang) */
export const instantInvoiceCopy = ar;

export function fieldError(lang: MarketingLang, code: string | undefined): string | undefined {
  if (!code) return undefined;
  const copy = getInstantInvoiceCopy(lang);
  return copy.errors[code] ?? code;
}

export function formatMoney(value: string | number, lang: MarketingLang = "ar", currency?: string) {
  const n = typeof value === "string" ? parseFloat(value) : value;
  const curr = currency ?? (lang === "en" ? "SAR" : "ر.س");
  const locale = lang === "en" ? "en-SA" : "ar-SA";
  if (Number.isNaN(n) || n === null || n === undefined) return `0.00 ${curr}`;
  return `${n.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${curr}`;
}

export type { InstantInvoiceDraft, InstantInvoiceCopy };
