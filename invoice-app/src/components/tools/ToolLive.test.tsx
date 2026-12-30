import { describe, expect, it } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { renderWithRouter } from '#/test/render-with-router'
import { UaeTrnCheckerTool } from '#/components/ae/UaeTrnCheckerTool'
import { UaeVatCalculatorTool } from '#/components/ae/UaeVatCalculatorTool'
import { EndOfServiceCalculatorTool } from './EndOfServiceCalculatorTool'
import { GosiCalculatorTool } from './GosiCalculatorTool'
import { TrnCheckerTool } from './TrnCheckerTool'
import { VatCalculatorTool } from './VatCalculatorTool'
import { ZatcaQrDecoder } from './ZatcaQrDecoder'

const LIVE = '[aria-live="polite"], [role="status"]'

async function panel(ui: ReactElement) {
  renderWithRouter(ui)
  await screen.findAllByRole('textbox')
  return document.querySelector<HTMLElement>('[data-tool-result]')!
}

/** Typing must announce the answer only, from a region that was there before the answer. */
function expectOneLiveRegion(result: HTMLElement) {
  expect(result.matches(LIVE)).toBe(false)
  const regions = result.querySelectorAll(LIVE)
  expect(regions).toHaveLength(1)
  return regions[0]!
}

const fill = (id: string, value: string) =>
  fireEvent.change(document.getElementById(id)!, { target: { value } })

describe('result panels announce the headline only', () => {
  const cases: Array<[string, ReactElement, () => void, RegExp, RegExp]> = [
    ['VAT', <VatCalculatorTool lang="en" />, () => fill('vat-amount', '100'), /115\.00/, /100\.00/],
    ['UAE VAT', <UaeVatCalculatorTool lang="en" />, () => fill('uae-vat-amount', '100'), /105\.00/, /100\.00/],
    ['GOSI', <GosiCalculatorTool lang="en" />, () => fill('gosi-basic', '8000'), /Net salary/i, /hazards/i],
    [
      'end of service',
      <EndOfServiceCalculatorTool lang="en" />,
      () => {
        fill('eos-wage', '8000')
        fill('eos-start', '2018-01-01')
        fill('eos-end', '2026-06-30')
      },
      /48,000\.00/,
      /20,000\.00/,
    ],
  ]
  for (const [name, ui, type, headline, detail] of cases) {
    it(name, async () => {
      const result = await panel(ui)
      const before = expectOneLiveRegion(result)
      type()
      const live = expectOneLiveRegion(result)
      expect(live).toBe(before)
      expect(live.textContent).toMatch(headline)
      expect(live.textContent).not.toMatch(detail)
      expect(result.textContent).toMatch(detail)
    })
  }

  it('Saudi VAT number', async () => {
    const result = await panel(<TrnCheckerTool lang="en" />)
    fill('trn-input', '300000000000003')
    expect(expectOneLiveRegion(result).querySelector('li')).toBeNull()
  })

  it('UAE TRN', async () => {
    const result = await panel(<UaeTrnCheckerTool lang="en" />)
    fill('uae-trn-input', '100123456700003')
    expect(expectOneLiveRegion(result).textContent).toBe('Valid format')
  })

  it('QR decoder', async () => {
    const result = await panel(<ZatcaQrDecoder lang="en" />)
    fireEvent.click(screen.getByRole('button', { name: /sample/i }))
    const live = expectOneLiveRegion(result)
    expect(live.textContent).toMatch(/No format issues/)
    expect(live.textContent).not.toMatch(/300000000000003/)
  })
})
