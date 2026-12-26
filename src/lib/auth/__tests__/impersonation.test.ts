/**
 * What a borrowed view may do, asked of the proxy itself: the rule was never
 * wrong, its CALL SITE once was (it sat below the public-route return, so the
 * account-creating routes under `/api/auth` skipped it).
 */
import { NextRequest } from 'next/server'

const mockShared = vi.fn()
vi.mock('@/lib/auth/shared/session', () => ({ sharedRequestFor: () => mockShared() }))
vi.mock('@/lib/simulation/demo-ticket', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/simulation/demo-ticket')>()),
  siteIsPrivate: () => false,
}))

import { proxy } from '@/proxy'
import {
  IMPERSONATION_EXEMPT_PREFIXES,
  IMPERSONATION_LABELS,
  isImpersonationExempt,
  isReadOnlyMethod,
} from '../impersonation'

const STAFF = { id: 'colleague', role: 'BETREUUNG', scope: 'ALL_DOMAINS', isSystemAdmin: true }

function session(borrowed: boolean) {
  mockShared.mockResolvedValue({
    identities: { staff: STAFF, resident: null },
    borrowed,
    isNewcomer: false,
  })
}

async function isRefused(method: string, pathname: string): Promise<boolean> {
  const response = await proxy(new NextRequest(`http://localhost${pathname}`, { method }))
  if (response.status !== 403) return false
  return (await response.json()).error === IMPERSONATION_LABELS.blocked
}

describe('a borrowed view is read-only on every path', () => {
  beforeEach(() => session(true))

  it.each([
    ['POST', '/residents/new'],
    ['PATCH', '/api/residents/abc'],
    ['DELETE', '/api/housing/xyz'],
    ['PUT', '/api/incidents/1'],
    // Server actions are POSTs to the page they live on.
    ['POST', '/settings'],
    // Public, so that signing in works, and creating accounts or passwords.
    ['POST', '/api/auth/invite'],
    ['POST', '/api/auth/handover'],
    ['POST', '/api/auth/claim-invite'],
    ['POST', '/api/auth/change-password'],
    ['POST', '/api/auth/provision/claim'],
    ['POST', '/register'],
  ])('refuses %s %s', async (method, pathname) => {
    expect(await isRefused(method, pathname)).toBe(true)
  })

  it.each([
    ['GET', '/'],
    ['GET', '/residents'],
    ['HEAD', '/api/export/residents'],
  ])('allows %s %s, because looking is the whole point', async (method, pathname) => {
    expect(await isRefused(method, pathname)).toBe(false)
  })

  it('lets you back out, or an administrator would be trapped in a colleague’s account', async () => {
    for (const prefix of IMPERSONATION_EXEMPT_PREFIXES) {
      expect(await isRefused('DELETE', prefix)).toBe(false)
      expect(await isRefused('POST', prefix)).toBe(false)
    }
  })
})

it('constrains nothing when the session is your own', async () => {
  session(false)
  expect(await isRefused('POST', '/residents/new')).toBe(false)
  expect(await isRefused('POST', '/api/auth/invite')).toBe(false)
})

it('does not exempt a route that merely starts with the same characters', () => {
  expect(isImpersonationExempt('/api/auth/impersonate/stop')).toBe(true)
  expect(isImpersonationExempt('/api/auth/impersonateXYZ')).toBe(false)
})

it.each([['get'], ['Get'], ['GET']])('is case-insensitive about the method (%s)', (method) => {
  expect(isReadOnlyMethod(method)).toBe(true)
})
