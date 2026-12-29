import { describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/react'
import { renderWithRouter } from '#/test/render-with-router'
import { TOOL_DEFINITIONS } from '#/lib/tools/copy'
import { ToolsHub } from './ToolsHub'

describe('free tools hub', () => {
  it('lists every Saudi tool once, grouped by purpose', async () => {
    renderWithRouter(<ToolsHub lang="en" />)
    await screen.findByRole('region', { name: 'Invoices and documents' })
    for (const tool of TOOL_DEFINITIONS) {
      const links = screen.getAllByRole('link').filter((a) => a.getAttribute('href') === `${tool.href}?lang=en`)
      expect(links, tool.href).toHaveLength(1)
    }
    const payroll = screen.getByRole('region', { name: 'Employees and salaries' })
    expect(within(payroll).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual([
      '/tools/end-of-service-calculator?lang=en',
      '/tools/gosi-calculator?lang=en',
      '/tools/salary-certificate?lang=en',
    ])
  })

  it('links the UAE tools and the UAE page', async () => {
    renderWithRouter(<ToolsHub lang="ar" />)
    const uae = await screen.findByRole('region', { name: 'أدوات الإمارات' })
    const hrefs = within(uae).getAllByRole('link').map((a) => a.getAttribute('href'))
    for (const href of ['/ae', '/ae/tools/invoice-generator', '/ae/tools/vat-calculator', '/ae/tools/trn-checker', '/ae/tools/e-invoicing-readiness'])
      expect(hrefs).toContain(href)
  })

  it('makes no popularity claim', async () => {
    renderWithRouter(<ToolsHub lang="en" />)
    await screen.findByRole('region', { name: 'Invoices and documents' })
    expect(document.body.textContent).not.toMatch(/most popular|الأكثر طلباً/i)
  })
})
