import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import { renderWithRouter } from '#/test/render-with-router'
import { AccountantPacketView } from './AccountantPacketView'

const row = (over: object) => ({
  id: 'i', seqNumber: 1, issueDate: '2026-11-05T10:00:00Z', subtotal: '100.00', vatAmount: '15.00', total: '115.00',
  status: 'unpaid', zatcaStatus: 'not_required', zatcaKind: null, ...over,
})

describe('Reports and drafts', () => {
  beforeEach(() => vi.clearAllMocks())

  it('adds up issued invoices only', async () => {
    renderWithRouter(
      <AccountantPacketView lang="en" isLoading={false} invoices={[row({}), row({ id: 'd', seqNumber: 2, status: 'draft' })]} />,
      '/workspace/accountant',
    )
    expect(await screen.findByText('Total VAT collected')).toBeTruthy()
    expect(document.body.textContent).toContain('15.00')
    expect(document.body.textContent).not.toContain('30.00')
  })

  it('says drafts are not counted when there is nothing else', async () => {
    renderWithRouter(<AccountantPacketView lang="en" isLoading={false} invoices={[row({ status: 'draft' })]} />, '/workspace/accountant')
    expect(await screen.findByText('No issued invoices yet. Drafts are not counted.')).toBeTruthy()
  })
})
