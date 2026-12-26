/**
 * Owner decision 2026-12: nobody signs in with a code (KL-/RES-/AOZ-…), and
 * there is no "Weiter mit OrangeCat" and no Lightning wallet here. Codes stay
 * as internal record identifiers; a real person reaches an existing profile
 * only through a personal claim link.
 */
import { readFileSync } from 'fs'

const findUser = vi.fn()
const findResident = vi.fn()
vi.mock('@/lib/db', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/db')>()),
  db: {
    query: {
      user: { findFirst: (...a: unknown[]) => findUser(...a) },
      resident: { findFirst: (...a: unknown[]) => findResident(...a) },
    },
  },
}))
const ensureSharedUser = vi.fn(async (side: string, id: string) => `aoz-${side}:${id}`)
vi.mock('@/lib/auth/shared/identity', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth/shared/identity')>()),
  ensureSharedUser: (side: string, id: string) => ensureSharedUser(side, id),
  bindSessionScope: vi.fn(),
}))

import { aozMethods } from '../methods'
import { CLAIM_PROOF, aozAuthEnv, domainCredentials, provisioning } from '../shared/runtime'
import { DEMO_CREDENTIAL_PREFIX, signTicket } from '@/lib/simulation/demo-ticket'

const FLEET_ENV = {
  NODE_ENV: 'production',
  ORANGECAT_OAUTH_CLIENT_ID: 'id',
  ORANGECAT_OAUTH_CLIENT_SECRET: 'secret',
  ACCOUNTKIT_LIGHTNING: '1',
} as NodeJS.ProcessEnv

beforeEach(() => vi.clearAllMocks())

describe('sign-in methods', () => {
  it('never offers OrangeCat or Lightning, even with the fleet env set', () => {
    const methods = aozMethods(FLEET_ENV)
    expect(methods.orangecat).toBe(false)
    expect(methods.lightning).toBe(false)
    expect(methods.password).toBe(true)
    expect(methods.passkey).toBe(true)
  })

  it('hides those variables from the runtime itself, so no provider is mounted', () => {
    const env = aozAuthEnv(FLEET_ENV)
    expect(env.ORANGECAT_OAUTH_CLIENT_ID).toBeUndefined()
    expect(env.ACCOUNTKIT_LIGHTNING).toBeUndefined()
    expect('ORANGECAT_OAUTH_CLIENT_SECRET' in env).toBe(false)
    expect(Object.keys(env)).toEqual(['NODE_ENV'])
    // Everything else passes through, live.
    expect(env.NODE_ENV).toBe('production')
  })

  it('the runtime is built with the filtered env', () => {
    expect(readFileSync('src/lib/auth/shared/runtime.ts', 'utf8')).toMatch(/env:\s*aozAuthEnv\(\)/)
  })
})

describe('a code is not a credential', () => {
  it('has no code claim proof', () => {
    expect(Object.keys(CLAIM_PROOF)).toEqual(['link'])
  })

  it('a code claim resolves to nobody, before any lookup', async () => {
    expect(await provisioning.resolve('code:KL-22BG6H')).toBeNull()
    expect(await provisioning.resolve('code:AOZ-ABC123')).toBeNull()
    expect(findUser).not.toHaveBeenCalled()
    expect(findResident).not.toHaveBeenCalled()
  })

  it('the domain credential refuses a login code, before any lookup', async () => {
    for (const code of ['KL-22BG6H', 'AOZ-ABC123', 'RES-SYNTHETIC1']) {
      expect(await domainCredentials.verify(code)).toBeNull()
    }
    expect(findUser).not.toHaveBeenCalled()
  })

  it('the login screen has no code door and the brand flag is gone', () => {
    const screen = readFileSync('src/app/(auth)/login/LoginScreen.tsx', 'utf8')
    expect(screen).not.toMatch(/codeDoor/)
    // Registering makes a NEW account; it never opens a profile that exists.
    expect(readFileSync('src/lib/config/brand.ts', 'utf8')).not.toMatch(/codeFirstLogin/)
  })
})

describe('the only domain credential is a /demo ticket for a SIMULATED persona', () => {
  const env = {
    DEMO_ACCESS_CODE: 'synthetic-demo',
    BETTER_AUTH_SECRET: 'synthetic'.padEnd(40, '-'),
  }
  beforeEach(() => Object.assign(process.env, env))
  afterEach(() => {
    delete process.env.DEMO_ACCESS_CODE
  })

  it('opens the persona whose row is simulated', async () => {
    findUser.mockResolvedValue({ id: 'sim-staff-jobcoach' })
    const result = await domainCredentials.verify(
      `${DEMO_CREDENTIAL_PREFIX}${signTicket('jobcoach')}`,
    )
    expect(result?.userId).toBe('aoz-staff:sim-staff-jobcoach')
    // The lookup itself demands isSimulated = true.
    const where = JSON.stringify(findUser.mock.calls[0][0].where, (_k, v) =>
      typeof v === 'object' && v && 'name' in v && typeof v.name === 'string' ? v.name : v,
    )
    expect(where).toContain('isSimulated')
  })

  it('opens nobody when no simulated row answers (a real person with that code included)', async () => {
    findUser.mockResolvedValue(undefined)
    expect(
      await domainCredentials.verify(`${DEMO_CREDENTIAL_PREFIX}${signTicket('jobcoach')}`),
    ).toBeNull()
    expect(ensureSharedUser).not.toHaveBeenCalled()
  })

  it('an unknown persona opens nobody', async () => {
    expect(
      await domainCredentials.verify(`${DEMO_CREDENTIAL_PREFIX}${signTicket('nobody')}`),
    ).toBeNull()
    expect(findUser).not.toHaveBeenCalled()
  })
})
