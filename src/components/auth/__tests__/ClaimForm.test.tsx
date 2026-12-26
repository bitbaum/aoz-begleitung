import '@testing-library/jest-dom/vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { authLabelsFor } from '@bitbaum/accountkit/auth'
import type { SignInMethods } from '@bitbaum/accountkit/auth'
import { ClaimForm } from '../AuthForms'

const METHODS = { password: true, passwordReset: true } as SignInMethods

function open(invitedEmail: string | null) {
  render(
    <ClaimForm
      labels={authLabelsFor('de')}
      methods={METHODS}
      next="/"
      signInPath="/login"
      signInLink={null}
      proof={{ kind: 'given', credential: 'link:synthetic' }}
      invitedEmail={invitedEmail}
    />,
  )
  return screen.getByLabelText(/mail/i)
}

it('fills in the address the invitation went to, and it stays editable', async () => {
  const field = open('colleague@example.test')
  await waitFor(() => expect(field).toHaveValue('colleague@example.test'))
  expect(field).not.toHaveAttribute('readonly')
})

it('asks for the address when the invitation does not know one', () => {
  expect(open(null)).toHaveValue('')
})
