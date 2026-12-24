/**
 * The assistant answers as the person asking: their world, their verbs.
 * Until 2026-12-24 its tools took no viewer at all, so a /demo persona could
 * ask it for a list of clients and read real codes and addresses.
 */
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { PgDialect } from 'drizzle-orm/pg-core'
import type { SQL } from 'drizzle-orm'

const calls = vi.hoisted(() => ({ where: [] as unknown[], counts: 0 }))
vi.mock('@/lib/db', async (original) => {
  const list = {
    findMany: async (args: { where?: unknown }) => {
      calls.where.push(args.where)
      return []
    },
  }
  return {
    ...(await original<typeof import('@/lib/db')>()),
    db: {
      query: { resident: list, housingUnit: list, incident: list },
      $count: async (_table: unknown, where: unknown) => {
        calls.counts++
        calls.where.push(where)
        return 1
      },
    },
  }
})

import { executeStaffChatTool, type StaffChatViewer } from '../staff-chat-tools'

const viewer = (over: object = {}) =>
  ({
    id: 'u1',
    role: 'BETREUUNG',
    scope: 'ALL_DOMAINS',
    siteAccess: 'ALL_UNITS',
    assignedUnitIds: [],
    isSystemAdmin: false,
    isSimulated: false,
    ...over,
  }) as unknown as StaffChatViewer

const dialect = new PgDialect()
const compiled = (where: unknown) => dialect.sqlToQuery(where as SQL)

describe('the staff assistant reads as the person asking', () => {
  beforeEach(() => {
    calls.where = []
    calls.counts = 0
  })

  it.each(['search_residents', 'get_housing_units', 'get_recent_incidents', 'get_dashboard_stats'])(
    '%s names the world in every query, for both worlds',
    async (tool) => {
      for (const isSimulated of [true, false]) {
        calls.where = []
        await executeStaffChatTool(tool, {}, viewer({ isSimulated }))
        expect(calls.where.length).toBeGreaterThan(0)
        for (const where of calls.where) {
          const { sql, params } = compiled(where)
          expect(sql).toContain('"isSimulated"')
          expect(params).toContain(isSimulated)
        }
      }
    },
  )

  it('refuses what the pages refuse this role', async () => {
    const coach = viewer({ role: 'JOBCOACH', scope: 'OWN_DOMAIN' })
    const result = await executeStaffChatTool('get_dashboard_stats', {}, coach)
    expect(result).toMatchObject({ pendingTransfers: undefined })
    const inspector = viewer({ role: 'INSPEKTION', scope: 'OWN_DOMAIN' })
    calls.where = []
    expect(await executeStaffChatTool('search_residents', {}, inspector)).toHaveProperty('error')
    expect(calls.where).toEqual([])
  })
})
