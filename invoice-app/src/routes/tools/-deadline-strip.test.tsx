import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import type { ComponentType, ReactNode } from 'react'

vi.mock('#/components/marketing/MarketingLayout', () => ({
  MarketingLayout: ({ deadline }: { deadline?: boolean; children: ReactNode }) => (
    <div data-testid="layout" data-deadline={String(Boolean(deadline))} />
  ),
}))

const PAGES = {
  '/tools/zatca-qr': [() => import('./zatca-qr'), false],
  '/tools/zatca-xml-validator': [() => import('./zatca-xml-validator'), false],
  '/tools/zatca-wave-checker': [() => import('./zatca-wave-checker'), false],
  '/tools/vat-calculator': [() => import('./vat-calculator'), true],
} as const

describe('deadline strip on tool pages', () => {
  for (const [path, [load, shown]] of Object.entries(PAGES)) {
    it(`${path}: ${shown ? 'shown' : 'hidden'}`, async () => {
      const { Route } = await load()
      vi.spyOn(Route, 'useSearch').mockReturnValue({ lang: 'en' } as never)
      const Page = Route.options.component as ComponentType
      render(<Page />)
      expect(screen.getByTestId('layout').dataset.deadline).toBe(String(shown))
    })
  }
})
