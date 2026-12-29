import { describe, expect, it } from 'vitest'
import { countLabel } from './count-label'

describe('countLabel', () => {
  it.each([
    [0, 'Invoices', 'الفواتير'],
    [1, '1 invoice', 'فاتورة واحدة'],
    [2, '2 invoices', 'فاتورتان'],
    [5, '5 invoices', '5 فواتير'],
    [11, '11 invoices', '11 فاتورة'],
    [103, '103 invoices', '103 فواتير'],
    [100, '100 invoices', '100 فاتورة'],
  ])('%i invoices', (n, en, ar) => {
    expect(countLabel('invoices', n, 'en')).toBe(en)
    expect(countLabel('invoices', n, 'ar')).toBe(ar)
  })

  it('shows the plain name while the list is loading', () => {
    expect(countLabel('customers', undefined, 'en')).toBe('Customers')
    expect(countLabel('quotes', undefined, 'ar')).toBe('عروض الأسعار')
  })
})
