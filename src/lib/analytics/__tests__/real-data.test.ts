import { readFileSync } from 'fs'
import {
  EMPTY_PLACEHOLDER_SCOPE,
  excludesPlaceholders,
  isRealRow,
  scopeFromFlags,
  servedRows,
  type PlaceholderScope,
} from '../real-data'

const scope: PlaceholderScope = { residentIds: new Set(['placeholder-1']) }

describe('which rows belong to the pilot', () => {
  it('drops a row whose resident is an unclaimed placeholder', () => {
    expect(isRealRow({ residentId: 'placeholder-1' }, scope)).toBe(false)
  })

  it('keeps a real row', () => {
    expect(isRealRow({ residentId: 'emil' }, scope)).toBe(true)
  })

  it('keeps everything when there are no placeholders', () => {
    // A real deployment must not have its numbers quietly filtered.
    const rows = [{ residentId: 'a' }, { residentId: 'b' }]
    expect(excludesPlaceholders(rows, EMPTY_PLACEHOLDER_SCOPE)).toEqual(rows)
  })

  it('keeps a row linked to nobody', () => {
    expect(isRealRow({}, scope)).toBe(true)
    expect(isRealRow({ residentId: null }, scope)).toBe(true)
  })
})

describe('work queues are about people somebody is serving', () => {
  /**
   * Live 2026-10-02: «Check-ins diese Woche» named Amir, Yusuf and Tesfay, and
   * «Kein Deutsch-Test erfasst» Nour, Tesfay, Leyla and Dawit — all
   * placeholders, nobody behind any of them.
   */
  const placements = [
    { id: 'p1', resident: { id: 'placeholder-1' } },
    { id: 'p2', resident: { id: 'emil' } },
  ]

  it('drops a placeholder carried one level down', () => {
    expect(servedRows(placements, (p) => p.resident.id, scope).map((p) => p.id)).toEqual(['p2'])
  })

  it.each([
    ['src/app/(admin)/page.tsx', ['servedRows(placements', 'servedRows(jobCaseload']],
    // «Kein Deutsch-Test erfasst»: excluded in the QUERY, so the row limit
    // counts real people rather than being spent on placeholders first.
    ['src/lib/actions/learning.ts', ['eq(resident.isPlaceholder, false)']],
  ])('%s builds its queues from served rows only', (file, calls) => {
    // The queries live in pages and a shared action; a pure predicate cannot
    // see whether a page USES it, so the wiring is pinned here.
    const source = readFileSync(file, 'utf8').replace(/\s+/g, '')
    for (const call of calls) expect(source).toContain(call.replace(/\s+/g, ''))
  })
})

describe('the simulated world never reaches the pilot numbers', () => {
  const residents = [
    { id: 'real', isPlaceholder: false, isSimulated: false },
    { id: 'placeholder', isPlaceholder: true, isSimulated: false },
    { id: 'sim', isPlaceholder: false, isSimulated: true },
    // The WIT-426 placeholders once marked simulated: both flags.
    { id: 'sim-placeholder', isPlaceholder: true, isSimulated: true },
  ]
  const units = [
    { id: 'wit-458', isSimulated: false },
    { id: 'sim-zh-01', isSimulated: true },
  ]

  it('without a viewer (every KPI) drops simulated residents and units like placeholders', () => {
    const scope = scopeFromFlags(residents, units)
    expect(
      excludesPlaceholders(
        residents.map((r) => ({ residentId: r.id })),
        scope,
      ),
    ).toEqual([{ residentId: 'real' }])
    expect(isRealRow({ housingUnitId: 'sim-zh-01' }, scope)).toBe(false)
    expect(isRealRow({ housingUnitId: 'wit-458' }, scope)).toBe(true)
  })

  it('a real viewer gets exactly the KPI scope', () => {
    const kpi = scopeFromFlags(residents, units)
    const real = scopeFromFlags(residents, units, { isSimulated: false })
    expect([...real.residentIds].sort()).toEqual([...kpi.residentIds].sort())
  })

  it("a /demo persona's queues show the simulated world and never a real person", () => {
    const scope = scopeFromFlags(residents, units, { isSimulated: true })
    const kept = excludesPlaceholders(
      residents.map((r) => ({ residentId: r.id })),
      scope,
    )
    expect(kept).toEqual([{ residentId: 'sim' }])
    expect(isRealRow({ housingUnitId: 'wit-458' }, scope)).toBe(false)
  })

  it('the loader selects the simulated flag (under-selection reads as real)', () => {
    const source = readFileSync('src/lib/analytics/real-data.ts', 'utf8')
    expect(source).toMatch(/isSimulated:\s*true/)
  })
})
