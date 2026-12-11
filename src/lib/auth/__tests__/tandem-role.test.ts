/**
 * A tandem volunteer is a third kind of account: neither staff nor client.
 * These are the guarantees that make that true, each asserted on the policy
 * itself so no page has to remember them.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  ALL_PERMISSIONS,
  ASSIGNABLE_STAFF_ROLES,
  ROLE_PERMISSIONS,
  STAFF_ROLES,
  hasPermission,
  type StaffCapabilities,
} from '@/lib/auth/role-policy'

const volunteer = (over: Partial<StaffCapabilities> = {}): StaffCapabilities => ({
  role: 'TANDEM',
  scope: 'OWN_DOMAIN',
  isSystemAdmin: false,
  ...over,
})

describe('the TANDEM role', () => {
  it('holds exactly one verb: its own tandems', () => {
    expect(ROLE_PERMISSIONS.TANDEM).toEqual(['tandem:own'])
  })

  it.each(ALL_PERMISSIONS.filter((p) => p !== 'tandem:own'))('never holds %s', (permission) => {
    expect(hasPermission(volunteer(), permission)).toBe(false)
  })

  it('is not widened by a stored ALL_DOMAINS or an isSystemAdmin flag', () => {
    for (const subject of [
      volunteer({ scope: 'ALL_DOMAINS' }),
      volunteer({ isSystemAdmin: true }),
    ]) {
      expect(hasPermission(subject, 'residents:read')).toBe(false)
      expect(hasPermission(subject, 'clientFacts:read')).toBe(false)
      expect(hasPermission(subject, 'users:manage')).toBe(false)
    }
  })

  it('cannot be created from the staff form', () => {
    expect(STAFF_ROLES).toContain('TANDEM')
    expect(ASSIGNABLE_STAFF_ROLES).not.toContain('TANDEM')
  })

  it('is the only holder of tandem:own — a coordinator or an admin is not "a volunteer"', () => {
    for (const role of STAFF_ROLES.filter((r) => r !== 'TANDEM')) {
      for (const subject of [
        { role, scope: 'ALL_DOMAINS' as const, isSystemAdmin: true },
        { role, scope: 'OWN_DOMAIN' as const, isSystemAdmin: false },
      ]) {
        expect({ role, held: hasPermission(subject, 'tandem:own') }).toEqual({ role, held: false })
      }
    }
  })

  it('coordination belongs to the volunteering coordination', () => {
    expect(
      hasPermission(
        { role: 'FREIWILLIGENARBEIT', scope: 'OWN_DOMAIN', isSystemAdmin: false },
        'tandem:coordinate',
      ),
    ).toBe(true)
    expect(
      hasPermission(
        { role: 'LIEGENSCHAFTEN', scope: 'OWN_DOMAIN', isSystemAdmin: false },
        'tandem:coordinate',
      ),
    ).toBe(false)
  })
})

describe('the session layer keeps volunteers out of staff surfaces', () => {
  const auth = readFileSync(join(process.cwd(), 'src/lib/auth/index.ts'), 'utf8')

  it('getCurrentUser filters TANDEM sessions out', () => {
    const body = auth.slice(auth.indexOf('export async function getCurrentUser'))
    expect(body.slice(0, 600)).toMatch(/isVolunteerRole\(session\.role\)\s*\?\s*null/)
  })
})

describe('the volunteer area cannot reach a client record', () => {
  const dir = join(process.cwd(), 'src/app/(volunteer)')
  const files = (path: string): string[] =>
    readdirSync(path).flatMap((entry) => {
      const child = join(path, entry)
      return statSync(child).isDirectory() ? files(child) : [child]
    })

  it('finds the volunteer pages', () => {
    expect(files(dir).length).toBeGreaterThan(1)
  })

  it.each(files(dir))('%s names no resident or client-fact table', (file) => {
    const code = readFileSync(file, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '')
    for (const forbidden of [
      /\bresident\b/,
      /\bclientPermit\b/,
      /\bclientInsurance\b/,
      /\bclientHealthContact\b/,
      /\bclientLegalContact\b/,
      /\bplacement\b/,
      /\bhousingUnit\b/,
    ]) {
      expect({ file, forbidden: String(forbidden), hit: forbidden.test(code) }).toEqual({
        file,
        forbidden: String(forbidden),
        hit: false,
      })
    }
  })
})
