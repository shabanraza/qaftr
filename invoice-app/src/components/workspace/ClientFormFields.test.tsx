import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import type { PartyIssue } from '@zatca/shared'
import { emptyClientForm } from '#/lib/workspace/client-form'
import { ClientFormFields } from './ClientFormFields'

function Form() {
  const [form, setForm] = useState(emptyClientForm)
  const [issues, setIssues] = useState<PartyIssue[]>([])
  const [id, setId] = useState('new')
  return (
    <>
      <button onClick={() => setId('c1')}>edit</button>
      <ClientFormFields lang="en" form={form} setForm={setForm} issues={issues} setIssues={setIssues} detailsKey={id} detailsOpen />
    </>
  )
}

describe('ClientFormFields', () => {
  it('drops the Saudi VAT error and digit keypad once the customer is abroad', () => {
    render(<Form />)
    const vat = screen.getByLabelText('VAT number')
    fireEvent.change(vat, { target: { value: 'GB123456789' } })
    expect(vat.getAttribute('aria-invalid')).toBe('true')
    expect(vat.getAttribute('inputmode')).toBe('numeric')
    fireEvent.change(screen.getByLabelText('Country'), { target: { value: 'GB' } })
    expect(vat.getAttribute('aria-invalid')).toBeNull()
    expect(vat.getAttribute('inputmode')).toBeNull()
  })

  it('keeps the focus in the name field when another customer is opened', () => {
    render(<Form />)
    const name = screen.getByLabelText('Name')
    name.focus()
    fireEvent.click(screen.getByText('edit'))
    expect(document.activeElement).toBe(name)
    expect(name.isConnected).toBe(true)
  })
})
