import '@testing-library/jest-dom/vitest'
import { render, screen } from '@testing-library/react'
import Link, { LinkAccess } from '../Link'

const both = (
  <>
    <Link href="/housing/new" className="btn-primary">
      Neue Unterkunft
    </Link>
    <Link href="/housing/abc" className="font-medium text-action hover:underline">
      Birkenweg 3
    </Link>
  </>
)

describe('Link', () => {
  it('is a link for whoever may open the page', () => {
    render(<LinkAccess held={['housing:read', 'housing:write']}>{both}</LinkAccess>)
    expect(screen.getAllByRole('link')).toHaveLength(2)
  })

  it('leaves out a button and keeps a name as text for everybody else', () => {
    render(<LinkAccess held={['incidents:read']}>{both}</LinkAccess>)
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
    expect(screen.queryByText('Neue Unterkunft')).not.toBeInTheDocument()
    expect(screen.getByText('Birkenweg 3')).toHaveClass('font-medium', { exact: true })
  })

  it('is an ordinary link outside the team’s side', () => {
    render(both)
    expect(screen.getAllByRole('link')).toHaveLength(2)
  })
})
