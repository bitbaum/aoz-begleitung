import { readFileSync, readdirSync } from 'fs'
import { join } from 'path'
import { rankCandidates, scoreCandidate, type MatchFactor } from '@/lib/match/engine'
import {
  agendaFactors,
  MATCH_REASON_KEYS,
  type AgendaMatchCandidate,
  type AgendaMatchSubject,
} from '@/lib/match/activities'

const now = new Date('2026-12-08T10:00:00Z')
const factors = agendaFactors(now)

const offer = (over: Partial<AgendaMatchCandidate>): AgendaMatchCandidate => ({
  id: 'x',
  kind: 'activity',
  category: 'SPORT',
  cost: 'PAID',
  languages: [],
  startsAt: null,
  ...over,
})

const nobody: AgendaMatchSubject = { interests: [], languages: [] }
const sporty: AgendaMatchSubject = { interests: ['SPORT'], languages: ['Arabisch'] }

describe('the match engine', () => {
  it('never ranks a person who said nothing below one who said something', () => {
    // Unknown factors drop out of numerator AND denominator.
    const silent = scoreCandidate(nobody, offer({ cost: 'FREE' }), factors)
    const told = scoreCandidate(sporty, offer({ cost: 'FREE' }), factors)
    expect(silent.score).toBe(1)
    expect(told.score).toBe(1)
  })

  it('gives every suggested result at least one reason', () => {
    const ranked = rankCandidates(
      sporty,
      [offer({ id: 'paid-nothing', category: 'CULTURE' }), offer({ id: 'free', cost: 'FREE' })],
      factors,
      5,
    )
    expect(ranked.map((r) => r.candidate.id)).toEqual(['free'])
    for (const result of ranked) expect(result.reasons.length).toBeGreaterThan(0)
  })

  it('names the reasons, strongest first', () => {
    const result = scoreCandidate(
      sporty,
      offer({ cost: 'FREE', languages: ['ar'], startsAt: new Date('2026-12-10T18:00:00Z') }),
      factors,
    )
    expect(result.reasons[0]).toBe(MATCH_REASON_KEYS.interest)
    expect(result.reasons).toEqual(
      expect.arrayContaining([
        MATCH_REASON_KEYS.language,
        MATCH_REASON_KEYS.free,
        MATCH_REASON_KEYS.soon,
      ]),
    )
  })

  it('ranks a matching interest above a mismatch', () => {
    const ranked = rankCandidates(
      sporty,
      [
        offer({ id: 'culture', category: 'CULTURE', cost: 'FREE' }),
        offer({ id: 'sport', cost: 'FREE' }),
      ],
      factors,
      5,
    )
    expect(ranked.map((r) => r.candidate.id)).toEqual(['sport', 'culture'])
  })

  it('suggests a house event because it is in the house', () => {
    const result = scoreCandidate(
      nobody,
      offer({ kind: 'houseEvent', category: null, cost: null }),
      factors,
    )
    expect(result.reasons).toEqual([MATCH_REASON_KEYS.house])
  })

  it('puts a recommendation from the team first, and says so', () => {
    const ranked = rankCandidates(
      sporty,
      [
        offer({ id: 'sport', cost: 'FREE' }),
        offer({ id: 'tip', category: 'CULTURE', recommended: true }),
      ],
      factors,
      5,
    )
    expect(ranked.map((r) => r.candidate.id)).toContain('tip')
    const tip = ranked.find((r) => r.candidate.id === 'tip')!
    expect(tip.reasons[0]).toBe(MATCH_REASON_KEYS.recommended)
  })

  it('respects the limit', () => {
    const many = Array.from({ length: 9 }, (_, i) => offer({ id: `o${i}`, cost: 'FREE' }))
    expect(rankCandidates(nobody, many, factors, 5)).toHaveLength(5)
  })

  it('clamps a factor that overshoots', () => {
    const loud: MatchFactor<null, null> = {
      id: 'loud',
      weight: 1,
      judge: () => ({ known: true, value: 7, reason: 'r' }),
    }
    expect(scoreCandidate(null, null, [loud]).score).toBe(1)
  })
})

describe('the engine stays pure', () => {
  it('imports no database and no Next', () => {
    const dir = join(__dirname, '..')
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.ts'))) {
      const source = readFileSync(join(dir, file), 'utf8')
      expect({ file, db: /@\/lib\/db|drizzle-orm|from 'next/.test(source) }).toEqual({
        file,
        db: false,
      })
    }
  })
})
