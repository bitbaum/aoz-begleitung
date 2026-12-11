import '@testing-library/jest-dom/vitest'
import { useState } from 'react'
import { render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LOGIN_LABELS } from '@/lib/constants/labels'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams('token=tok'),
  usePathname: () => '/claim',
}))

import { ACCOUNTKIT_CLAIM_EMAIL, ClaimScreen } from '../ClaimScreen'

function answer(data: { name: string; email: string | null }) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify({ success: true, data }))),
  )
}

/** Stands in for AccountKit's ClaimForm: a controlled field with its id. */
function FakeAccountKitForm() {
  const [email, setEmail] = useState('')
  return (
    <>
      <input id={ACCOUNTKIT_CLAIM_EMAIL} value={email} onChange={(e) => setEmail(e.target.value)} />
      <output data-testid="state">{email}</output>
    </>
  )
}

afterEach(() => vi.unstubAllGlobals())

describe('/claim', () => {
  it('fills in the address the invitation went to, and it stays editable', async () => {
    answer({ name: 'Synthetic Colleague', email: 'colleague@example.test' })
    render(<ClaimScreen />)
    const field = await screen.findByLabelText(/mail/i)
    await waitFor(() => expect(field).toHaveValue('colleague@example.test'))
    expect(field).not.toHaveAttribute('readonly')
  })

  it('fills AccountKit’s own field, so its state (not just the DOM) holds the address', async () => {
    answer({ name: 'Synthetic Colleague', email: 'colleague@example.test' })
    render(<ClaimScreen accountkit={<FakeAccountKitForm />} />)
    await waitFor(() =>
      expect(screen.getByTestId('state')).toHaveTextContent('colleague@example.test'),
    )
  })

  it('asks for the address when the invitation does not know one', async () => {
    answer({ name: 'Synthetic Colleague', email: null })
    render(<ClaimScreen />)
    const field = await screen.findByLabelText(/mail/i)
    expect(field).toHaveValue('')
  })

  it('does not show the sign-in page’s "one login, both roles" line', async () => {
    answer({ name: 'Synthetic Colleague', email: null })
    render(<ClaimScreen />)
    await screen.findByLabelText(/mail/i)
    expect(screen.queryByText(LOGIN_LABELS.audienceHint)).not.toBeInTheDocument()
  })
})
