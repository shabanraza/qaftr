import { describe, expect, it, vi } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import { renderWithRouter } from '#/test/render-with-router'
import { PaymentRemindersCard } from './PaymentRemindersCard'

const show = (over: object = {}) => {
  const onChange = vi.fn(async (_on: boolean): Promise<unknown> => undefined)
  renderWithRouter(<PaymentRemindersCard lang="en" isPro on={false} ownerEmail="me@example.com" onChange={onChange} onConfirmEmail={async () => undefined} {...over} />)
  return onChange
}

describe('payment reminders in Settings', () => {
  it('offers Pro instead of the switch on the free plan', async () => {
    show({ isPro: false })
    expect(await screen.findByRole('link', { name: 'Upgrade to Pro' })).toBeTruthy()
    expect(screen.queryByRole('checkbox')).toBeNull()
  })

  it('turns on, and says where replies go', async () => {
    const onChange = show()
    fireEvent.click(await screen.findByRole('checkbox', { name: /Email customers/ }))
    expect(onChange).toHaveBeenCalledWith(true)
    expect(screen.getByText(/me@example.com/)).toBeTruthy()
  })

  it('says to confirm the email address when it is not confirmed', async () => {
    show({ onChange: async () => { throw new Error('EMAIL_NOT_VERIFIED') } })
    fireEvent.click(await screen.findByRole('checkbox'))
    expect(await screen.findByText(/Confirm your email first/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Send confirmation link' }))
    expect(await screen.findByText(/Open the link in your email/)).toBeTruthy()
  })
})
