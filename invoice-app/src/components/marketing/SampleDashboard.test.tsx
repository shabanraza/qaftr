import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import { SampleDashboard } from './SampleDashboard'
import { getComparison } from '#/lib/marketing/comparison'

describe('sample dashboard', () => {
  it('says when invoices are due in words, so the example never goes out of date', () => {
    const { container } = render(<SampleDashboard lang="en" />)
    expect(container.textContent).toContain('10 days late')
    expect(container.textContent).toContain('Due in 3 days')
    expect(container.textContent).not.toMatch(/20\d\d/)
  })
})

describe('competitor price range', () => {
  it('quotes entry plans only (69 to about 100), before VAT', () => {
    expect(JSON.stringify(getComparison('en'))).toContain('From about SAR 69–100/month, most before VAT')
    expect(JSON.stringify(getComparison('ar'))).toContain('٦٩–١٠٠')
  })
})
