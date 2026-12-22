import { describe, expect, it } from 'vitest'
import { nudgeEmail, resetPasswordEmail, welcomeEmail } from './templates'

const site = 'https://qaftr.com'

const cases = [
  ['reset', resetPasswordEmail({ name: 'Sara', url: 'https://qaftr.com/reset-password?token=abc' }), 'https://qaftr.com/reset-password?token=abc'],
  ['welcome', welcomeEmail({ name: 'Sara', verifyUrl: 'https://qaftr.com/api/auth/verify-email?token=v1', siteUrl: site }), 'https://qaftr.com/api/auth/verify-email?token=v1'],
  ['nudge', nudgeEmail({ name: 'Sara', siteUrl: site, unsubscribeUrl: 'https://qaftr.com/api/email/unsubscribe?u=1&s=x' }), 'https://qaftr.com/api/email/unsubscribe?u=1&amp;s=x'],
] as const

describe('email templates', () => {
  it.each(cases)('%s puts Arabic before English', (_name, content) => {
    const arabic = content.text.search(/[؀-ۿ]/)
    const english = content.text.search(/[A-Za-z]{4,}/)
    expect(arabic).toBeGreaterThanOrEqual(0)
    expect(arabic).toBeLessThan(english)
    expect(content.html).toContain('dir="rtl"')
    expect(content.subject.length).toBeGreaterThan(0)
  })

  it.each(cases)('%s has its main link in html and text', (_name, content, htmlUrl) => {
    expect(content.html).toContain(htmlUrl)
    expect(content.text).toContain(htmlUrl.replace('&amp;', '&'))
  })

  it('welcome links to the workspace and the next invoice', () => {
    const content = welcomeEmail({ name: 'Sara', verifyUrl: 'https://x/v', siteUrl: site })
    expect(content.html).toContain('https://qaftr.com/workspace/new-invoice')
    expect(content.text).toContain('https://qaftr.com/workspace')
  })

  it('welcome does not claim an invoice is saved, since people also sign up without one', () => {
    const content = welcomeEmail({ name: 'Sara', verifyUrl: 'https://x/v', siteUrl: site })
    expect(content.text).not.toContain('your invoice is saved')
    expect(content.text).not.toContain('وفاتورتك محفوظة')
    expect(content.text).not.toContain('next invoice')
    expect(content.text).not.toContain('الفاتورة التالية')
  })

  it('nudge links to a new invoice', () => {
    const content = nudgeEmail({ name: 'Sara', siteUrl: site, unsubscribeUrl: 'https://x/u' })
    expect(content.html).toContain('https://qaftr.com/workspace/new-invoice')
  })

  it('escapes names in html and keeps them in text', () => {
    const content = welcomeEmail({ name: '<script>x</script> سارة', verifyUrl: 'https://x/v', siteUrl: site })
    expect(content.html).not.toContain('<script>')
    expect(content.html).toContain('&lt;script&gt;')
    expect(content.text).toContain('<script>x</script> سارة')
  })
})
