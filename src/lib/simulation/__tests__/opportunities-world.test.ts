import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/node-postgres'
import { opportunity, opportunityApplication } from '@/lib/db/schema'
import { boardResetSteps } from '../../../../scripts/db/simulation/board'
import type { SimulationDb } from '../../../../scripts/db/simulation/context'
import { opportunityWorldFilter, opportunityIdInWorld } from '../world'

it('each board and application query returns only its own world in a real database', async () => {
  const pg = new PGlite()
  const queries = drizzle.mock()
  try {
    await pg.exec(
      'CREATE TABLE "Opportunity" ("id" text PRIMARY KEY, "isSimulated" boolean NOT NULL DEFAULT false);' +
        'CREATE TABLE "Resident" ("id" text PRIMARY KEY, "isSimulated" boolean NOT NULL);' +
        'CREATE TABLE "OpportunityApplication" ("id" text PRIMARY KEY, "opportunityId" text NOT NULL, "residentId" text);' +
        "INSERT INTO \"Opportunity\" VALUES ('real-offer', false), ('sim-offer', true);" +
        "INSERT INTO \"Resident\" VALUES ('real-person', false), ('sim-person', true);" +
        "INSERT INTO \"OpportunityApplication\" VALUES ('real-application', 'real-offer', 'real-person'), ('sim-application', 'sim-offer', 'sim-person');",
    )
    for (const [viewer, offerId, applicationId] of [
      [{ isSimulated: false }, 'real-offer', 'real-application'],
      [{ isSimulated: true }, 'sim-offer', 'sim-application'],
      [{}, 'real-offer', 'real-application'],
    ] as const) {
      const board = queries
        .select({ id: opportunity.id })
        .from(opportunity)
        .where(opportunityWorldFilter(viewer))
        .toSQL()
      expect((await pg.query(board.sql, board.params)).rows).toEqual([{ id: offerId }])
      const applications = queries
        .select({ id: opportunityApplication.id })
        .from(opportunityApplication)
        .where(opportunityIdInWorld(viewer, opportunityApplication.opportunityId))
        .toSQL()
      expect((await pg.query(applications.sql, applications.params)).rows).toEqual([
        { id: applicationId },
      ])
    }
    await pg.exec(
      'INSERT INTO "Opportunity" VALUES (\'protected-sim-offer\', true);' +
        "INSERT INTO \"OpportunityApplication\" VALUES ('real-reference', 'protected-sim-offer', 'real-person');",
    )
    const reset = boardResetSteps(queries as unknown as SimulationDb)
      .find((step) => step.label === 'simulated offers')!
      .query.toSQL()
    await pg.query(reset.sql, reset.params)
    expect((await pg.query('SELECT id FROM "Opportunity" ORDER BY id')).rows).toEqual([
      { id: 'protected-sim-offer' },
      { id: 'real-offer' },
    ])
  } finally {
    await pg.close()
  }
})
