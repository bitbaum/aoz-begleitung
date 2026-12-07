import { readFileSync } from 'fs'
import {
  DEMO_CREDENTIAL_PREFIX,
  DEMO_TICKET_TTL_MS,
  DEMO_UNLOCK_TTL_MS,
  accessCodeMatches,
  demoEnabled,
  isUnlocked,
  personaOfTicket,
  signTicket,
  signUnlock,
} from '../demo-ticket'
import { inViewerWorld, viewerWorld } from '../world'
import { DEMO_PERSONAS, personaByKey, personaCode } from '../personas'
import { ROLE_PERMISSIONS } from '@/lib/auth/role-policy'

const ENV = {
  DEMO_ACCESS_CODE: 'Sonnenblume-42',
  BETTER_AUTH_SECRET: 'synthetic'.padEnd(40, '-'),
}
const NOW = Date.UTC(2026, 11, 7, 9)

describe('/demo exists only with its access code', () => {
  it('is off without DEMO_ACCESS_CODE (the page is a 404)', () => {
    expect(demoEnabled({ BETTER_AUTH_SECRET: ENV.BETTER_AUTH_SECRET })).toBe(false)
    expect(demoEnabled({ ...ENV, DEMO_ACCESS_CODE: '   ' })).toBe(false)
    expect(demoEnabled(ENV)).toBe(true)
  })

  it('nothing verifies while it is off, not even a token signed while it was on', () => {
    const ticket = `${DEMO_CREDENTIAL_PREFIX}${signTicket('jobcoach', NOW, ENV)}`
    expect(personaOfTicket(ticket, NOW, ENV)).toBe('jobcoach')
    expect(personaOfTicket(ticket, NOW, { BETTER_AUTH_SECRET: ENV.BETTER_AUTH_SECRET })).toBeNull()
  })

  it('matches the access code, trimmed and case-insensitive, and nothing else', () => {
    expect(accessCodeMatches(' sonnenblume-42 ', ENV)).toBe(true)
    expect(accessCodeMatches('Sonnenblume-43', ENV)).toBe(false)
    expect(accessCodeMatches('', ENV)).toBe(false)
    expect(accessCodeMatches(undefined, ENV)).toBe(false)
  })
})

describe('the unlock cookie and the persona ticket', () => {
  it('an unlock lasts 12 hours', () => {
    const token = signUnlock(NOW, ENV)
    expect(isUnlocked(token, NOW + DEMO_UNLOCK_TTL_MS - 1, ENV)).toBe(true)
    expect(isUnlocked(token, NOW + DEMO_UNLOCK_TTL_MS, ENV)).toBe(false)
  })

  it('a ticket lasts a minute and names its persona', () => {
    const ticket = `${DEMO_CREDENTIAL_PREFIX}${signTicket('betreuung', NOW, ENV)}`
    expect(personaOfTicket(ticket, NOW + DEMO_TICKET_TTL_MS - 1, ENV)).toBe('betreuung')
    expect(personaOfTicket(ticket, NOW + DEMO_TICKET_TTL_MS, ENV)).toBeNull()
  })

  it('changing the access code ends every open door', () => {
    const token = signUnlock(NOW, ENV)
    expect(isUnlocked(token, NOW, { ...ENV, DEMO_ACCESS_CODE: 'new-code' })).toBe(false)
  })

  it('refuses a forged, tampered or cross-purpose token', () => {
    const unlock = signUnlock(NOW, ENV)
    const ticket = signTicket('admin', NOW, ENV)
    // An unlock cookie is not a ticket, and the other way round.
    expect(personaOfTicket(`${DEMO_CREDENTIAL_PREFIX}${unlock}`, NOW, ENV)).toBeNull()
    expect(isUnlocked(ticket, NOW, ENV)).toBe(false)
    // A payload re-signed by nobody.
    const [, mac] = ticket.split('.')
    const forged = `${Buffer.from(JSON.stringify({ p: 'ticket', k: 'admin', e: NOW * 2 })).toString('base64url')}.${mac}`
    expect(personaOfTicket(`${DEMO_CREDENTIAL_PREFIX}${forged}`, NOW, ENV)).toBeNull()
    expect(personaOfTicket(`${DEMO_CREDENTIAL_PREFIX}${ticket}x`, NOW, ENV)).toBeNull()
  })

  it('an old login code is never a credential', () => {
    for (const code of ['KL-22BG6H', 'AOZ-ABC123', 'RES-SYNTHETIC1', 'demo:KL-22BG6H']) {
      expect(personaOfTicket(code, NOW, ENV)).toBeNull()
    }
  })
})

describe('personas', () => {
  it('covers every role the demo promises, with unique keys and record codes', () => {
    const keys = DEMO_PERSONAS.map((p) => p.key)
    expect(new Set(keys).size).toBe(keys.length)
    expect(new Set(DEMO_PERSONAS.map(personaCode)).size).toBe(keys.length)
    for (const key of [
      'admin',
      'betreuung',
      'jobcoach',
      'freiwilligenarbeit',
      'liegenschaften',
      'sozialarbeit',
      'klient',
      'inspektion',
      'tandem',
    ]) {
      expect(personaByKey(key)).toBeDefined()
    }
  })

  it('only the Admin persona administers, with every domain', () => {
    const admins = DEMO_PERSONAS.filter((p) => p.isSystemAdmin)
    expect(admins.map((p) => [p.key, p.scope])).toEqual([['admin', 'ALL_DOMAINS']])
  })

  it('every staff persona of a role that exists holds that role, nothing invented', () => {
    for (const persona of DEMO_PERSONAS.filter((p) => p.side === 'staff')) {
      if (persona.role === 'INSPEKTION' || persona.role === 'TANDEM') continue
      expect(Object.keys(ROLE_PERMISSIONS)).toContain(persona.role)
    }
  })
})

describe('two worlds', () => {
  it('a real viewer sees real rows, a persona simulated ones', () => {
    expect(viewerWorld(null)).toBe(false)
    expect(inViewerWorld({ isSimulated: false }, { isSimulated: false })).toBe(true)
    expect(inViewerWorld({ isSimulated: false }, { isSimulated: true })).toBe(false)
    expect(inViewerWorld({ isSimulated: true }, { isSimulated: false })).toBe(false)
    expect(inViewerWorld({ isSimulated: true }, { isSimulated: true })).toBe(true)
  })

  it.each([
    ['src/app/(admin)/residents/page.tsx', 'residentWorldFilter(currentUser)'],
    ['src/app/(admin)/housing/page.tsx', 'unitWorldFilter(viewer)'],
    ['src/app/(admin)/residents/[id]/page.tsx', 'inViewerWorld(staff, resident)'],
    ['src/app/(admin)/housing/[id]/page.tsx', 'inViewerWorld(viewer, unit)'],
    ['src/app/(admin)/page.tsx', 'loadPlaceholderScope(user)'],
  ])('%s keeps its viewer inside their world', (file, call) => {
    expect(readFileSync(file, 'utf8').replace(/\s+/g, '')).toContain(call.replace(/\s+/g, ''))
  })
})

describe('real people never get a persona door', () => {
  it('the sign-in screen does not link to /demo', () => {
    for (const file of [
      'src/app/(auth)/login/LoginScreen.tsx',
      'src/app/(auth)/login/LoginForm.tsx',
    ]) {
      expect(readFileSync(file, 'utf8')).not.toMatch(/\/demo\b/)
    }
  })
})
