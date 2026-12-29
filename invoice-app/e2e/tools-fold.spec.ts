import { test, expect, open } from './fixtures'
import type { Page } from '@playwright/test'

/**
 * Every free tool is usable on a laptop without scrolling: its main inputs and
 * its result (or Download) sit inside the first screen, in both languages.
 */
const TOOLS: Record<string, string[]> = {
  '/tools/vat-calculator': ['#vat-amount', '[data-tool-result]'],
  '/tools/trn-checker': ['#trn-input', '[data-tool-result]'],
  '/tools/zatca-wave-checker': ['#wave-revenue-2025', 'button[type="submit"]'],
  '/tools/quotation': ['#q-seller-name', '#q-buyer-name', '#q-line-0-price', '[data-tool-result]'],
  '/tools/credit-note': ['#cn-orig-number', '#cn-seller-name', '[data-tool-result]'],
  '/tools/receipt-voucher': ['#rv-from', '#rv-amount', '#rv-purpose', '[data-tool-result]'],
  '/tools/non-tax-invoice': ['#nt-seller-name', '#nt-buyer-name', '#nt-line-0-price', '[data-tool-result]'],
  '/tools/salary-certificate': ['#sc-company', '#sc-employee', '#sc-basic', '[data-tool-result]'],
  '/tools/zatca-qr': ['textarea', '[data-tool-result]'],
  '/tools/zatca-xml-validator': ['textarea', '[data-tool-result]'],
  '/tools/end-of-service-calculator': ['#eos-wage', '#eos-end', '#eos-reason', '[data-tool-result]'],
  '/tools/gosi-calculator': ['#gosi-basic', '#gosi-other', '[data-tool-result]'],
  '/ae/tools/vat-calculator': ['#uae-vat-amount', '[data-tool-result]'],
  '/ae/tools/trn-checker': ['#uae-trn-input', '[data-tool-result]'],
  '/ae/tools/invoice-generator': ['#ae-inv-supplier-name', '#ae-inv-recipient-name', '#ae-inv-line-0-price', '[data-tool-result]'],
  '/ae/tools/e-invoicing-readiness': ['#uae-revenue', '[data-testid="readiness-submit"]'],
}

async function expectInFirstScreen(page: Page, selector: string) {
  const box = await page.locator(selector).first().boundingBox()
  expect(box, `${selector} is rendered`).not.toBeNull()
  const height = page.viewportSize()!.height
  expect(Math.round(box!.y + box!.height), `${selector} ends inside the first ${height}px`).toBeLessThanOrEqual(height)
}

test.describe('free tools fit the first screen', () => {
  test.use({ webFonts: true })
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== 'desktop', 'laptop sizes only')
  })

  for (const [path, selectors] of Object.entries(TOOLS)) {
    for (const lang of ['ar', 'en'] as const) {
      test(`${path} [${lang}]`, async ({ page }) => {
        await page.setViewportSize({ width: 1280, height: 720 })
        await open(page, lang === 'en' ? `${path}?lang=en` : path)
        await page.evaluate(() => document.fonts.ready)
        for (const size of [{ width: 1280, height: 720 }, { width: 1536, height: 735 }]) {
          await page.setViewportSize(size)
          for (const selector of selectors) await expectInFirstScreen(page, selector)
        }
      })
    }
  }

  test('Download stays on screen while a long document form scrolls', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await open(page, '/tools/quotation?lang=en')
    for (let i = 0; i < 8; i++) await page.getByRole('button', { name: 'Add item' }).click()
    await page.locator('#q-terms').scrollIntoViewIfNeeded()
    await expect(page.locator('[data-tool-result]').getByRole('button', { name: 'Download PDF' })).toBeInViewport()
  })
})
