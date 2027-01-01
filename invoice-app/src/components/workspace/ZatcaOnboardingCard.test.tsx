import type { ComponentProps } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ZatcaOnboardingCard as Card } from './ZatcaOnboardingCard'
import type { ZatcaOnboardingStatus } from './ZatcaOnboardingCard'

const actions = { onRenew: vi.fn(async (_v: { otp?: string }) => undefined), onAutoSend: vi.fn(async (_on: boolean) => undefined) }
const ZatcaOnboardingCard = (p: Omit<ComponentProps<typeof Card>, keyof typeof actions> & Partial<typeof actions>) => <Card {...actions} {...p} />

const READY: ZatcaOnboardingStatus = {
  env: 'sandbox',
  gate: null,
  hasBusiness: true,
  sellerReady: true,
  sandboxOtp: '123345',
  allowance: { used: 0, limit: 3 },
  problem: null,
  unit: null,
}

describe('ZatcaOnboardingCard', () => {
  it('renders nothing when the integration is disabled on this deployment', () => {
    const { container } = render(<ZatcaOnboardingCard lang="en" status={{ ...READY, env: null, gate: 'ZATCA_DISABLED' }} onOnboard={vi.fn()} />)
    expect(container.textContent).toBe('')
  })

  it('says production opens in stages instead of showing the form', () => {
    render(<ZatcaOnboardingCard lang="en" status={{ ...READY, env: 'production', sandboxOtp: null, gate: 'ZATCA_NOT_OPEN' }} onOnboard={vi.fn()} />)
    expect(screen.getByText(/support@qaftr.com/)).toBeTruthy()
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
  })

  it('asks for a complete profile before onboarding', () => {
    render(<ZatcaOnboardingCard lang="en" status={{ ...READY, sellerReady: false }} onOnboard={vi.fn()} />)
    expect(screen.getByText(/Complete the business profile above/)).toBeTruthy()
    expect(screen.getByRole('button', { name: /Connect to ZATCA/ }).hasAttribute('disabled')).toBe(true)
  })

  it('gives example placeholders for the activity and branch fields', () => {
    render(<ZatcaOnboardingCard lang="en" status={READY} onOnboard={vi.fn(async () => undefined)} />)
    expect((screen.getByLabelText(/Business activity/) as HTMLInputElement).placeholder).toBe('Retail trading')
    expect((screen.getByLabelText(/Branch name/) as HTMLInputElement).placeholder).toBe('Head Office')
  })

  it('in the sandbox uses the test OTP and sends the industry and branch', async () => {
    const onOnboard = vi.fn(async (_v: unknown) => undefined)
    render(<ZatcaOnboardingCard lang="en" status={READY} onOnboard={onOnboard} />)
    expect(screen.getByText(/ZATCA test environment/)).toBeTruthy()
    expect(screen.queryByLabelText(/One-time password/)).toBeNull()
    fireEvent.change(screen.getByLabelText(/Business activity/), { target: { value: 'Retail' } })
    fireEvent.change(screen.getByLabelText(/Branch name/), { target: { value: 'Riyadh branch' } })
    fireEvent.click(screen.getByRole('button', { name: /Connect to ZATCA/ }))
    await waitFor(() => expect(onOnboard).toHaveBeenCalledWith({ industry: 'Retail', branchName: 'Riyadh branch' }))
  })

  it('asks for the Fatoora OTP outside the sandbox and validates it', async () => {
    const onOnboard = vi.fn(async (_v: unknown) => undefined)
    render(<ZatcaOnboardingCard lang="en" status={{ ...READY, env: 'production', sandboxOtp: null }} onOnboard={onOnboard} />)
    fireEvent.change(screen.getByLabelText(/Business activity/), { target: { value: 'Retail' } })
    fireEvent.change(screen.getByLabelText(/One-time password/), { target: { value: '12' } })
    fireEvent.click(screen.getByRole('button', { name: /Connect to ZATCA/ }))
    expect(await screen.findByText(/6 digits/)).toBeTruthy()
    expect(onOnboard).not.toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText(/One-time password/), { target: { value: '٦٥٤٣٢١' } })
    fireEvent.click(screen.getByRole('button', { name: /Connect to ZATCA/ }))
    await waitFor(() => expect(onOnboard).toHaveBeenCalledWith({ industry: 'Retail', otp: '654321' }))
  })

  it('explains server errors in plain words', async () => {
    const onOnboard = vi.fn(async () => {
      throw new Error('OTP_REJECTED')
    })
    render(<ZatcaOnboardingCard lang="ar" status={{ ...READY, env: 'production', sandboxOtp: null }} onOnboard={onOnboard} />)
    fireEvent.change(screen.getByLabelText(/النشاط التجاري/), { target: { value: 'تجزئة' } })
    fireEvent.change(screen.getByLabelText(/رمز التحقق/), { target: { value: '123456' } })
    fireEvent.click(screen.getByRole('button', { name: /الربط مع هيئة الزكاة/ }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/رمز التحقق غير صحيح أو منتهي/)
  })

  it('tells the owner how to get the OTP, per environment', () => {
    const { rerender } = render(<ZatcaOnboardingCard lang="en" status={{ ...READY, env: 'production', sandboxOtp: null }} onOnboard={vi.fn()} />)
    expect(screen.getByText(/Onboard new solution unit\/device/)).toBeTruthy()
    expect(screen.queryByText(/Simulation Portal/)).toBeNull()
    rerender(<ZatcaOnboardingCard lang="en" status={{ ...READY, env: 'simulation', sandboxOtp: null }} onOnboard={vi.fn()} />)
    expect(screen.getByText(/Simulation Portal/)).toBeTruthy()
  })

  it('shows the connected device once onboarded', () => {
    render(
      <ZatcaOnboardingCard
        lang="en"
        status={{
          ...READY,
          unit: {
            id: 'u1',
            status: 'active',
            commonName: 'Qaftr-EGS-abcd1234',
            egsSerial: '1-Qaftr|2-Web|3-x',
            certNotAfter: new Date('2031-11-13T00:00:00Z'),
            createdAt: new Date('2026-11-13T00:00:00Z'),
            autoSend: true,
          },
        }}
        onOnboard={vi.fn()}
      />,
    )
    expect(screen.getByText(/Connected to ZATCA/)).toBeTruthy()
    expect(screen.getByText('Qaftr-EGS-abcd1234')).toBeTruthy()
    expect(screen.getByText(/2031/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Connect to ZATCA/ })).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('warns when the device certificate expires within 30 days', () => {
    const soon = new Date(Date.now() + 10 * 24 * 3600 * 1000)
    render(
      <ZatcaOnboardingCard
        lang="en"
        status={{
          ...READY,
          unit: { id: 'u1', status: 'active', commonName: 'Qaftr-EGS-x', egsSerial: 's', certNotAfter: soon, createdAt: new Date(), autoSend: true },
        }}
        onOnboard={vi.fn()}
      />,
    )
    expect(screen.getByRole('alert').textContent).toMatch(/expires in 10 days/)
  })

  const unit = { id: 'u1', status: 'active', commonName: 'Qaftr-EGS-x', egsSerial: 's', certNotAfter: new Date('2036-01-01'), createdAt: new Date(), autoSend: true }

  it('renews the certificate with a new OTP', async () => {
    const onRenew = vi.fn(async (_v: { otp?: string }) => undefined)
    render(<ZatcaOnboardingCard lang="en" status={{ ...READY, env: 'production', sandboxOtp: null, unit, problem: 'RECONNECT_REQUIRED' }} onOnboard={vi.fn()} onRenew={onRenew} />)
    expect(screen.getByRole('alert').textContent).toMatch(/no longer accepts/)
    expect(screen.queryByText('Connected to ZATCA')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Renew certificate' }))
    expect(screen.getByText(/Renewing Existing Cryptographic Stamp/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Renew certificate' }))
    expect(await screen.findByText(/6 digits/)).toBeTruthy()
    fireEvent.change(screen.getByLabelText(/One-time password/), { target: { value: '654321' } })
    fireEvent.click(screen.getByRole('button', { name: 'Renew certificate' }))
    await waitFor(() => expect(onRenew).toHaveBeenCalledWith({ otp: '654321' }))
    expect(await screen.findByText('Certificate renewed.')).toBeTruthy()
  })

  it('shows the free allowance, and none on Pro', () => {
    const { rerender } = render(<ZatcaOnboardingCard lang="en" status={{ ...READY, unit, allowance: { used: 2, limit: 3 } }} onOnboard={vi.fn()} />)
    expect(screen.getByTestId('zatca-allowance').textContent).toMatch(/2 of 3 invoices/)
    rerender(<ZatcaOnboardingCard lang="en" status={{ ...READY, unit, allowance: { used: 40, limit: null } }} onOnboard={vi.fn()} />)
    expect(screen.queryByTestId('zatca-allowance')).toBeNull()
  })

  it('turns automatic sending off', () => {
    const onAutoSend = vi.fn(async (_on: boolean) => undefined)
    render(<ZatcaOnboardingCard lang="en" status={{ ...READY, unit }} onOnboard={vi.fn()} onAutoSend={onAutoSend} />)
    fireEvent.click(screen.getByRole('checkbox'))
    expect(onAutoSend).toHaveBeenCalledWith(false)
  })

  it('offers to connect again when the VAT number changed', () => {
    render(<ZatcaOnboardingCard lang="en" status={{ ...READY, env: 'production', sandboxOtp: null, unit, problem: 'VAT_NUMBER_CHANGED' }} onOnboard={vi.fn()} />)
    expect(screen.getByRole('button', { name: /Connect to ZATCA/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Renew certificate' })).toBeNull()
  })
})
