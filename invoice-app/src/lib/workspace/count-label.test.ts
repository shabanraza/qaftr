import { describe, expect, it } from 'vitest'
import { countLabel } from './count-label'

describe('countLabel', () => {
  it.each([
    [0, 'Invoices', 'الفواتير'],
    [1, '1 invoice', 'فاتورة واحدة'],
    [2, '2 invoices', 'فاتورتان'],
    [5, '5 invoices', '٥ فواتير'],
    [11, '11 invoices', '١١ فاتورة'],
    [103, '103 invoices', '١٠٣ فواتير'],
    [100, '100 invoices', '١٠٠ فاتورة'],
  ])('%i invoices', (n, en, ar) => {
    expect(countLabel('invoices', n, 'en')).toBe(en)
    expect(countLabel('invoices', n, 'ar')).toBe(ar)
  })

  it('uses the right Arabic form after a round hundred', () => {
    expect(countLabel('customers', 11, 'ar')).toBe('١١ عميلًا')
    expect(countLabel('customers', 100, 'ar')).toBe('١٠٠ عميل')
    expect(countLabel('customers', 102, 'ar')).toBe('١٠٢ عميل')
  })

  it('shows the plain name while the list is loading', () => {
    expect(countLabel('customers', undefined, 'en')).toBe('Customers')
    expect(countLabel('quotes', undefined, 'ar')).toBe('عروض الأسعار')
  })
})
