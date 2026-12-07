import { getTableConfig } from 'drizzle-orm/pg-core'
import * as schema from '@/lib/db/schema'
import * as relations from '@/lib/db/relations'

/**
 * The S1 board tables live in `schema-board.ts`, re-exported from `schema.ts`
 * — an import cycle that is only safe while every reference back into
 * `schema.ts` stays lazy. Building each table's config runs those callbacks;
 * an eager reference would throw here instead of at the first query.
 */
describe('the board tables', () => {
  const tables = {
    ClientFoundListing: schema.clientFoundListing,
    PartnerLink: schema.partnerLink,
    PartnerListing: schema.partnerListing,
    ExternalApplication: schema.externalApplication,
    TrialCheckIn: schema.trialCheckIn,
    ListingCorrection: schema.listingCorrection,
  }

  it.each(Object.entries(tables))('%s is exported from the schema and builds', (name, table) => {
    const config = getTableConfig(table)
    expect(config.name).toBe(name)
    for (const fk of config.foreignKeys) {
      // Resolving the reference reads the other table; undefined would throw.
      expect(fk.reference().foreignTable).toBeDefined()
    }
  })

  it('keeps the finder off the listing itself', () => {
    const columns = getTableConfig(schema.opportunity).columns.map((c) => c.name)
    expect(columns).not.toContain('residentId')
    expect(columns).not.toContain('foundByResidentId')
    expect(columns).toEqual(expect.arrayContaining(['programme', 'typicalDay', 'takenAt']))
  })

  it('stores only a hash of a partner token', () => {
    const columns = getTableConfig(schema.partnerLink).columns.map((c) => c.name)
    expect(columns).toContain('tokenHash')
    expect(columns).not.toContain('token')
  })

  it('records a trial end reason as nullable text on the application', () => {
    const column = getTableConfig(schema.opportunityApplication).columns.find(
      (c) => c.name === 'endReason',
    )
    expect(column?.notNull).toBe(false)
  })

  it('has relations for every board table', () => {
    expect(relations.clientFoundListingRelations).toBeDefined()
    expect(relations.partnerListingRelations).toBeDefined()
    expect(relations.trialCheckInRelations).toBeDefined()
    expect(relations.listingCorrectionRelations).toBeDefined()
  })
})
