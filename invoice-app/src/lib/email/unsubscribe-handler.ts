/**
 * /api/email/unsubscribe. GET shows a confirm page (link scanners follow GETs,
 * so a GET never unsubscribes); POST unsubscribes, from the page's form or from
 * a mail client's one-click List-Unsubscribe-Post. Bilingual, Arabic first.
 */
import { verifyUnsubscribe } from './unsubscribe'

export interface UnsubscribeDeps {
  secret: string
  now: Date
  markUnsubscribed: (userId: string, at: Date) => Promise<boolean>
  /** A customer who no longer wants payment reminders from one business. */
  stopClientReminders: (clientId: string, at: Date) => Promise<void>
}

function page(body: { ar: string; en: string }, form = ''): string {
  return `<!doctype html><html lang="ar"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Qaftr</title></head><body style="margin:0;padding:24px;background:#f9fafb;font-family:Arial,Helvetica,sans-serif;color:#111827"><main style="max-width:480px;margin:40px auto;background:#fff;padding:24px;border-radius:8px;line-height:1.6"><p dir="rtl" lang="ar" style="text-align:right">${body.ar}</p><p dir="ltr" lang="en">${body.en}</p>${form}<p style="margin-top:24px"><a href="/" style="color:#0f5132">qaftr.com</a></p></main></body></html>`
}

function html(content: string, status = 200): Response {
  return new Response(content, {
    status,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
  })
}

export async function handleUnsubscribe(request: Request, deps: UnsubscribeDeps): Promise<Response> {
  const url = new URL(request.url)
  const clientId = url.searchParams.get('c')
  const param = clientId === null ? 'u' : 'c'
  const id = clientId ?? url.searchParams.get('u') ?? ''
  const sig = url.searchParams.get('s') ?? ''
  const valid = id.length > 0 && id.length <= 200 && (await verifyUnsubscribe(id, sig, deps.secret, clientId === null ? 'unsubscribe' : 'stop-reminders'))
  if (!valid) {
    return html(
      page({
        ar: 'هذا الرابط غير صالح.',
        en: 'This link is not valid.',
      }),
      400,
    )
  }

  if (request.method === 'POST') {
    if (clientId !== null) {
      await deps.stopClientReminders(id, deps.now)
      return html(
        page({
          ar: 'تم. لن تصلك تذكيرات الدفع من هذا البائع بعد الآن.',
          en: "Done. You won't get payment reminders from this seller again.",
        }),
      )
    }
    await deps.markUnsubscribed(id, deps.now)
    return html(
      page({
        ar: 'تم. لن نرسل لك رسائل تذكير بعد الآن. ستصلك فقط رسائل الحساب مثل إعادة تعيين كلمة المرور.',
        en: "Done. We won't send you reminders again. You'll still get account emails such as password resets.",
      }),
    )
  }

  // Built from the verified values only, never the raw query string.
  const action = new URL(url.pathname, url.origin)
  action.searchParams.set(param, id)
  action.searchParams.set('s', sig)
  const actionAttr = `${action.pathname}${action.search}`
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
  return html(
    page(
      clientId === null
        ? { ar: 'هل تريد إيقاف رسائل التذكير من قافتر؟', en: 'Stop reminder emails from Qaftr?' }
        : { ar: 'هل تريد إيقاف تذكيرات الدفع من هذا البائع؟', en: 'Stop payment reminders from this seller?' },
      `<form method="post" action="${actionAttr}"><button type="submit" style="background:#0f5132;color:#fff;border:none;padding:10px 18px;border-radius:6px;font-size:15px;cursor:pointer">إيقاف التذكيرات · Stop reminders</button></form>`,
    ),
  )
}
