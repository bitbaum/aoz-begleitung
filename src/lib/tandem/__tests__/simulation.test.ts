import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  SIMULATED_EMAIL_DOMAIN,
  buildSimulatedRequests,
  buildSimulatedTandems,
  buildSimulatedVolunteers,
  seededRng,
} from '@/lib/tandem/simulation'
import { explainPairing } from '@/lib/tandem/pairing'

let n = 0
const newId = () => `id${++n}`
const now = new Date('2026-12-07T10:00:00Z')

function build(seed = 1) {
  const rng = seededRng(seed)
  const volunteers = buildSimulatedVolunteers(14, rng, newId, now)
  const residents = Array.from({ length: 30 }, (_, i) => ({ id: `res${i}` }))
  const requests = buildSimulatedRequests(residents, rng, newId)
  return { volunteers, residents, ...buildSimulatedTandems(requests, volunteers, rng, newId, now) }
}

describe('simulated tandem data', () => {
  it('is reproducible from a seed', () => {
    const strip = (x: ReturnType<typeof build>) => x.volunteers.map((v) => [v.firstName, v.status])
    expect(strip(build(7))).toEqual(strip(build(7)))
  })

  it('never uses a deliverable email address', () => {
    for (const v of build().volunteers)
      expect(v.email.endsWith(`@${SIMULATED_EMAIL_DOMAIN}`)).toBe(true)
  })

  it('covers every tandem state and only pairs what the real rules allow', () => {
    const { tandems, volunteers, requests } = build()
    expect(new Set(tandems.map((t) => t.status))).toEqual(new Set(['PROPOSED', 'ACTIVE', 'ENDED']))
    for (const t of tandems) {
      const v = volunteers.find((x) => x.id === t.volunteerId)!
      const r = requests.find((x) => x.id === t.requestId)!
      expect(explainPairing(r, v)).not.toBeNull()
      if (t.status === 'ACTIVE') expect(t.clientAgreedAt && t.volunteerAgreedAt).toBeTruthy()
    }
  })

  it('only asks for SIMULATED residents, at most once each', () => {
    const { requests, residents } = build()
    const ids = new Set(residents.map((r) => r.id))
    expect(requests.every((r) => ids.has(r.residentId))).toBe(true)
    expect(new Set(requests.map((r) => r.residentId)).size).toBe(requests.length)
  })

  it('does not simulate the directory or activities — they stay real', () => {
    const script = readFileSync(join(process.cwd(), 'scripts/db/simulation/community.ts'), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '')
    expect(script).not.toMatch(/\bdirectoryEntry\b|\bactivity\b/)
  })
})
