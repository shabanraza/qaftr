/**
 * Transactional email content. Every email is bilingual: Arabic first (rtl),
 * then English, with both html and text parts. Names are escaped in html.
 */
export interface EmailContent {
  subject: string
  html: string
  text: string
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

interface Section {
  greeting: string
  paragraphs: string[]
  /** [label, url] buttons/links in order. */
  links: [string, string][]
  footer?: string
}

function htmlSection(section: Section, dir: 'rtl' | 'ltr', lang: 'ar' | 'en'): string {
  const align = dir === 'rtl' ? 'right' : 'left'
  const paragraphs = section.paragraphs
    .map((p) => `<p style="margin:0 0 12px">${escapeHtml(p)}</p>`)
    .join('')
  const links = section.links
    .map(
      ([label, url], i) =>
        `<p style="margin:0 0 12px"><a href="${escapeHtml(url)}" style="${
          i === 0
            ? 'display:inline-block;background:#0f5132;color:#ffffff;padding:10px 18px;border-radius:6px;text-decoration:none'
            : 'color:#0f5132'
        }">${escapeHtml(label)}</a></p>`,
    )
    .join('')
  const footer = section.footer
    ? `<p style="margin:16px 0 0;color:#6b7280;font-size:13px">${escapeHtml(section.footer)}</p>`
    : ''
  return `<div dir="${dir}" lang="${lang}" style="text-align:${align};font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#111827"><p style="margin:0 0 12px">${escapeHtml(section.greeting)}</p>${paragraphs}${links}${footer}</div>`
}

function textSection(section: Section): string {
  return [
    section.greeting,
    ...section.paragraphs,
    ...section.links.map(([label, url]) => `${label}: ${url}`),
    ...(section.footer ? [section.footer] : []),
  ].join('\n\n')
}

function build(subject: string, ar: Section, en: Section): EmailContent {
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f9fafb"><div style="max-width:560px;margin:0 auto;background:#ffffff;padding:24px;border-radius:8px">${htmlSection(ar, 'rtl', 'ar')}<hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0">${htmlSection(en, 'ltr', 'en')}</div></body></html>`
  const text = `${textSection(ar)}\n\n----------\n\n${textSection(en)}\n`
  return { subject, html, text }
}

export function resetPasswordEmail({ name, url }: { name: string; url: string }): EmailContent {
  return build(
    'تعيين كلمة مرور جديدة | Reset your Qaftr password',
    {
      greeting: `مرحباً ${name}،`,
      paragraphs: [
        'طلبت تعيين كلمة مرور جديدة لحسابك في قافتر. الرابط صالح لمدة ساعة واحدة.',
        'إذا لم تطلب ذلك، تجاهل هذه الرسالة وستبقى كلمة المرور كما هي.',
      ],
      links: [['تعيين كلمة مرور جديدة', url]],
    },
    {
      greeting: `Hi ${name},`,
      paragraphs: [
        'You asked to set a new password for your Qaftr account. The link works for one hour.',
        "If you didn't ask for this, ignore this email and your password stays the same.",
      ],
      links: [['Set a new password', url]],
    },
  )
}

export function welcomeEmail({
  name,
  verifyUrl,
  siteUrl,
}: {
  name: string
  verifyUrl: string
  siteUrl: string
}): EmailContent {
  const newInvoice = `${siteUrl}/workspace/new-invoice`
  const workspace = `${siteUrl}/workspace`
  return build(
    'مرحباً بك في قافتر | Welcome to Qaftr',
    {
      greeting: `مرحباً ${name}،`,
      paragraphs: [
        'حسابك في قافتر جاهز، وفاتورتك محفوظة. بيانات نشاطك التجاري محفوظة أيضاً، فالفاتورة القادمة تأخذ أقل من دقيقة.',
        'أكّد بريدك الإلكتروني بالضغط على الزر، حتى تتمكن من استعادة حسابك إذا نسيت كلمة المرور.',
      ],
      links: [
        ['تأكيد البريد وفتح حسابي', verifyUrl],
        ['إنشاء الفاتورة التالية', newInvoice],
        ['فواتيري', workspace],
      ],
    },
    {
      greeting: `Hi ${name},`,
      paragraphs: [
        'Your Qaftr account is ready and your invoice is saved. Your business details are kept too, so the next invoice takes less than a minute.',
        'Confirm your email with the button below, so you can get back in if you forget your password.',
      ],
      links: [
        ['Confirm email and open my account', verifyUrl],
        ['Create your next invoice', newInvoice],
        ['My invoices', workspace],
      ],
    },
  )
}

export function nudgeEmail({
  name,
  siteUrl,
  unsubscribeUrl,
}: {
  name: string
  siteUrl: string
  unsubscribeUrl: string
}): EmailContent {
  const newInvoice = `${siteUrl}/workspace/new-invoice`
  return build(
    'فاتورتك القادمة جاهزة خلال دقيقة | Your next invoice takes a minute',
    {
      greeting: `مرحباً ${name}،`,
      paragraphs: [
        'أنشأت فاتورتك الأولى في قافتر قبل أسبوع. بيانات نشاطك التجاري محفوظة، فالفاتورة التالية تحتاج فقط العميل والمبلغ.',
      ],
      links: [['إنشاء الفاتورة التالية', newInvoice]],
      footer: `هذه رسالة تذكير واحدة فقط. لإيقاف رسائل التذكير: ${unsubscribeUrl}`,
    },
    {
      greeting: `Hi ${name},`,
      paragraphs: [
        'You made your first invoice on Qaftr a week ago. Your business details are saved, so the next one only needs the customer and the amount.',
      ],
      links: [['Create your next invoice', newInvoice]],
      footer: `This is a one-time reminder. To stop reminders: ${unsubscribeUrl}`,
    },
  )
}
