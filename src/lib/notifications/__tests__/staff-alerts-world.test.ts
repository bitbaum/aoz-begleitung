/**
 * The daily cron mails the shared team address. On 2026-12-08 it mailed
 * "93 Check-ins überfällig" counting invented /demo clients. These tests fail
 * when any query behind a cron step loses the real-world filter.
 *
 * Three layers:
 *  - every `where` the staff-alerts module queries with renders SQL that
 *    restricts BOTH the unit and the person to `isSimulated = false`;
 *  - the cron route itself queries no table (a new inline step would bypass
 *    this module, so it fails here instead);
 *  - the checker is mutation-tested: a filterless or simulated-world `where`
 *    must be rejected.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { and, eq, type SQL } from 'drizzle-orm'
import { PgDialect } from 'drizzle-orm/pg-core'
import { housingUnit, placement, resident } from '@/lib/db'
import { residentIdInWorld, unitIdInWorld } from '@/lib/simulation/world'
import { activeRealPlacementWhere, overdueIncidentWhere, STAFF_ALERT_WHERES } from '../staff-alerts'

const dialect = new PgDialect()

/**
 * Does this `where` keep only real rows of the named tables? Each table must
 * appear in a sub-select filtered on `"isSimulated" = <false>`.
 */
function keepsRealWorld(where: SQL, tables: readonly string[]): boolean {
  const { sql, params } = dialect.sqlToQuery(where)
  return tables.every((table) => {
    const re = new RegExp(`from "${table}" where "${table}"\\."isSimulated" = \\$(\\d+)`, 'g')
    const hits = [...sql.matchAll(re)]
    return hits.length > 0 && hits.every((m) => params[Number(m[1]) - 1] === false)
  })
}

const UNIT = (housingUnit as unknown as { [k: symbol]: string })[Symbol.for('drizzle:Name')]
const PERSON = (resident as unknown as { [k: symbol]: string })[Symbol.for('drizzle:Name')]

describe('cron staff alerts count the real world only', () => {
  it('overdue incident follow-ups: real unit, real reporter, real subject', () => {
    const where = overdueIncidentWhere(new Date('2026-12-08T08:00:00Z'))
    expect(keepsRealWorld(where, [UNIT, PERSON])).toBe(true)
    // reporter AND subject: two resident sub-selects, both real
    const { sql } = dialect.sqlToQuery(where)
    expect(sql.match(new RegExp(`from "${PERSON}" where`, 'g'))?.length).toBe(2)
  })

  it('overdue check-ins: real resident in a real unit', () => {
    expect(keepsRealWorld(activeRealPlacementWhere(), [UNIT, PERSON])).toBe(true)
  })

  it('every registered staff-alert query keeps the real world', () => {
    const now = new Date()
    for (const [name, build] of Object.entries(STAFF_ALERT_WHERES)) {
      expect({ name, real: keepsRealWorld(build(now), [UNIT]) }).toEqual({ name, real: true })
    }
  })

  it('the cron route queries no table itself — every step goes through a filtered module', () => {
    const route = readFileSync(
      join(__dirname, '..', '..', '..', 'app', 'api', 'cron', 'notifications', 'route.ts'),
      'utf8',
    )
    expect(route).not.toMatch(/db\.query\./)
    expect(route).not.toMatch(/db\s*\.\s*select/)
    expect(route).not.toMatch(/\.from\(/)
  })

  describe('the checker itself (mutation check)', () => {
    it('rejects a where without the world filter (the 2026-12-08 bug)', () => {
      expect(keepsRealWorld(eq(placement.status, 'ACTIVE'), [UNIT, PERSON])).toBe(false)
    })

    it('rejects a where filtering only the unit when the person is required', () => {
      const where = and(
        eq(placement.status, 'ACTIVE'),
        unitIdInWorld(null, placement.housingUnitId),
      )!
      expect(keepsRealWorld(where, [UNIT, PERSON])).toBe(false)
    })

    it('rejects the SIMULATED world', () => {
      const demo = { isSimulated: true }
      const where = and(
        residentIdInWorld(demo, placement.residentId),
        unitIdInWorld(demo, placement.housingUnitId),
      )!
      expect(keepsRealWorld(where, [UNIT, PERSON])).toBe(false)
    })
  })
})
