import '@testing-library/jest-dom/vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { LocaleProvider } from '@/lib/i18n/LocaleProvider'
import { tr } from '@/lib/i18n/dictionaries/tr'
import { uk } from '@/lib/i18n/dictionaries/uk'
import { LocalizedValidity } from '../LocalizedValidity'

function Form({ locale = 'tr' as const }: { locale?: 'tr' | 'uk' }) {
  return (
    <LocaleProvider locale={locale}>
      <LocalizedValidity />
      <form aria-label="f">
        <select aria-label="pick" required defaultValue="">
          <option value="">–</option>
          <option value="a">A</option>
        </select>
        <input aria-label="text" required />
        <input aria-label="mail" type="email" defaultValue="not-an-address" />
        <input aria-label="own" required />
      </form>
    </LocaleProvider>
  )
}

describe('portal validation messages', () => {
  it('says what is missing in the reader’s language, per kind of field', () => {
    render(<Form />)
    ;(screen.getByRole('form') as HTMLFormElement).checkValidity()
    expect((screen.getByLabelText('pick') as HTMLSelectElement).validationMessage).toBe(
      tr['validation.choose'],
    )
    expect((screen.getByLabelText('text') as HTMLInputElement).validationMessage).toBe(
      tr['validation.required'],
    )
    expect((screen.getByLabelText('mail') as HTMLInputElement).validationMessage).toBe(
      tr['validation.email'],
    )
  })

  it('in Ukrainian too — no browser-language bubble for any portal language', () => {
    render(<Form locale="uk" />)
    const field = screen.getByLabelText('text') as HTMLInputElement
    field.checkValidity()
    expect(field.validationMessage).toBe(uk['validation.required'])
  })

  it('clears its message as soon as the person edits the field', () => {
    render(<Form />)
    const field = screen.getByLabelText('text') as HTMLInputElement
    field.checkValidity()
    expect(field.validity.customError).toBe(true)
    fireEvent.input(field, { target: { value: 'x' } })
    expect(field.validity.customError).toBe(false)
    expect(field.checkValidity()).toBe(true)
  })

  it('leaves a form’s own custom message alone', () => {
    render(<Form />)
    const field = screen.getByLabelText('own') as HTMLInputElement
    field.setCustomValidity('Eigene Prüfung')
    field.checkValidity()
    expect(field.validationMessage).toBe('Eigene Prüfung')
  })
})
