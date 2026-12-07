import { randomBytes } from 'crypto'
import { hashPartnerToken, looksLikePartnerToken, partnerPath } from '../partner-links'

describe('partner links', () => {
  it('accepts a token as issued and nothing else', () => {
    const token = randomBytes(32).toString('base64url')
    expect(looksLikePartnerToken(token)).toBe(true)
    expect(looksLikePartnerToken('short')).toBe(false)
    expect(looksLikePartnerToken('../../etc/passwd'.padEnd(40, 'a'))).toBe(false)
    expect(looksLikePartnerToken(undefined)).toBe(false)
  })

  it('stores a hash, never the token', () => {
    const token = randomBytes(32).toString('base64url')
    expect(hashPartnerToken(token)).toMatch(/^[0-9a-f]{64}$/)
    expect(hashPartnerToken(token)).not.toContain(token)
  })

  it('opens under the public partner path', () => {
    expect(partnerPath('abc')).toBe('/partner/abc')
  })
})
