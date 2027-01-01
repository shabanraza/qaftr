import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { t } from './i18n'

describe('home badges', () => {
  it('localises the ZATCA Phase 1 badge in Arabic', () => {
    expect(t('ar').home.badgeZatca).toBe('زاتكا · مرحلة الإصدار (المرحلة الأولى)')
    expect(t('en').home.badgeZatca).toBe('ZATCA Phase 1 (Generation)')
  })

  it('has no hard-coded English-only ZATCA badge on the home page', () => {
    const src = readFileSync(resolve(process.cwd(), 'src/routes/index.tsx'), 'utf-8')
    expect(src).not.toMatch(/>\s*ZATCA Phase 1\s*</)
  })
})

describe('Pro plan promises', () => {
  // Templates are not a paid feature, and WhatsApp follow-ups work on the free
  // plan too: the reminders sold in Pro are the automatic emails.
  it.each(['ar', 'en'] as const)('sells only what Pro really adds [%s]', async (lang) => {
    const { getBillingCopy } = await import('#/lib/billing/copy')
    const text = JSON.stringify([t(lang).home, t(lang).support, getBillingCopy(lang).proBody])
    expect(text).not.toMatch(/templates|القوالب|WhatsApp reminder|تذكير[^"]*واتساب/i)
    expect(JSON.stringify(t(lang).home.free)).not.toMatch(/reminder|تذكير/i)
    expect(text).toMatch(lang === 'en' ? /Unlimited invoices/ : /فواتير غير محدودة|بلا حد/)
  })
})
