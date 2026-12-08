/**
 * `--reset`: delete the simulated world, and nothing else.
 *
 * Every step's WHERE reaches `isSimulated = true` through a subquery on
 * Resident, HousingUnit or User — never an id prefix alone — so a real row
 * cannot be in the blast radius even if it happened to carry a `sim-` id.
 * The order is FK-safe: children first, then residents, flats, and the
 * persona users (whose shared sign-in rows go before them).
 *
 * Steps are built as drizzle queries so the test can render each one's SQL
 * (`drizzle.mock()`) and prove the guard is in every single one.
 */
import { and, eq, inArray, or, sql } from 'drizzle-orm'
import {
  accountIdentity,
  agreementParty,
  appointment,
  careAssignment,
  careAttribute,
  conflictAgreement,
  expense,
  expenseShare,
  houseEvent,
  householdTask,
  housingUnit,
  incident,
  incidentInvolvement,
  learningRecord,
  message,
  placement,
  placementSpot,
  resident,
  residentClaimInvite,
  satisfactionCheckIn,
  settlement,
  sharedAuthUser,
  staffUnit,
  surveyInvitation,
  taskCompletion,
  user,
} from '@/lib/db'
import type { SimulationDb, SimulationResetHook } from './context'

export interface ResetStep {
  label: string
  /** A drizzle delete/update, awaited to run, `.toSQL()` to inspect. */
  query: { toSQL(): { sql: string; params: unknown[] } } & PromiseLike<unknown>
}

/**
 * The three roots every reset step reaches its rows through. Stream modules
 * use the same subqueries for their own steps (`SIMULATION_RESET_HOOKS`).
 */
export function simulatedParents(db: SimulationDb) {
  return {
    residents: db.select({ id: resident.id }).from(resident).where(eq(resident.isSimulated, true)),
    units: db
      .select({ id: housingUnit.id })
      .from(housingUnit)
      .where(eq(housingUnit.isSimulated, true)),
    users: db.select({ id: user.id }).from(user).where(eq(user.isSimulated, true)),
  }
}

/** Run a list of steps in order (a stream's reset hook). */
export async function runSteps(steps: readonly ResetStep[]): Promise<void> {
  for (const step of steps) await step.query
}

export function resetSteps(db: SimulationDb): ResetStep[] {
  const { residents: simResidents, units: simUnits, users: simUsers } = simulatedParents(db)
  const simTasks = db
    .select({ id: householdTask.id })
    .from(householdTask)
    .where(inArray(householdTask.housingUnitId, simUnits))
  const simIncidents = db
    .select({ id: incident.id })
    .from(incident)
    .where(
      or(
        inArray(incident.housingUnitId, simUnits),
        inArray(incident.subjectId, simResidents),
        inArray(incident.reportedById, simResidents),
      ),
    )
  const simAgreements = db
    .select({ id: conflictAgreement.id })
    .from(conflictAgreement)
    .where(inArray(conflictAgreement.incidentId, simIncidents))
  const simPlacements = db
    .select({ id: placement.id })
    .from(placement)
    .where(
      or(inArray(placement.residentId, simResidents), inArray(placement.housingUnitId, simUnits)),
    )
  const simExpenses = db
    .select({ id: expense.id })
    .from(expense)
    .where(
      or(
        inArray(expense.housingUnitId, simUnits),
        inArray(expense.paidById, simResidents),
        inArray(expense.createdById, simResidents),
      ),
    )
  // Shared sign-in users minted for simulated identities (`aoz-<side>:<id>`,
  // see lib/auth/shared/identity.ts ensureSharedUser). Matched on the exact
  // namespaced id AND the mapping, so a real person's account is never deleted.
  const simSharedUsers = db
    .select({ id: accountIdentity.sharedUserId })
    .from(accountIdentity)
    .where(
      or(
        and(
          inArray(accountIdentity.staffId, simUsers),
          sql`${accountIdentity.sharedUserId} = 'aoz-staff:' || ${accountIdentity.staffId}`,
        ),
        and(
          inArray(accountIdentity.residentId, simResidents),
          sql`${accountIdentity.sharedUserId} = 'aoz-resident:' || ${accountIdentity.residentId}`,
        ),
      ),
    )

  return [
    {
      label: 'task completions',
      query: db.delete(taskCompletion).where(inArray(taskCompletion.taskId, simTasks)),
    },
    {
      label: 'household tasks',
      query: db.delete(householdTask).where(inArray(householdTask.housingUnitId, simUnits)),
    },
    {
      label: 'incident involvements',
      query: db
        .delete(incidentInvolvement)
        .where(
          or(
            inArray(incidentInvolvement.incidentId, simIncidents),
            inArray(incidentInvolvement.residentId, simResidents),
          ),
        ),
    },
    {
      label: 'agreement parties',
      query: db
        .delete(agreementParty)
        .where(
          or(
            inArray(agreementParty.agreementId, simAgreements),
            inArray(agreementParty.residentId, simResidents),
          ),
        ),
    },
    {
      label: 'conflict agreements',
      query: db
        .delete(conflictAgreement)
        .where(inArray(conflictAgreement.incidentId, simIncidents)),
    },
    {
      label: 'incidents',
      query: db
        .delete(incident)
        .where(
          or(
            inArray(incident.housingUnitId, simUnits),
            inArray(incident.subjectId, simResidents),
            inArray(incident.reportedById, simResidents),
          ),
        ),
    },
    {
      label: 'satisfaction check-ins',
      query: db
        .delete(satisfactionCheckIn)
        .where(inArray(satisfactionCheckIn.placementId, simPlacements)),
    },
    {
      label: 'learning records',
      query: db.delete(learningRecord).where(inArray(learningRecord.residentId, simResidents)),
    },
    {
      label: 'care assignments',
      query: db
        .delete(careAssignment)
        .where(
          or(
            inArray(careAssignment.residentId, simResidents),
            inArray(careAssignment.staffId, simUsers),
          ),
        ),
    },
    {
      label: 'care attributes',
      query: db.delete(careAttribute).where(inArray(careAttribute.residentId, simResidents)),
    },
    {
      label: 'appointments',
      query: db
        .delete(appointment)
        .where(
          or(inArray(appointment.residentId, simResidents), inArray(appointment.staffId, simUsers)),
        ),
    },
    {
      label: 'messages written in the simulated world',
      query: db
        .delete(message)
        .where(
          or(
            inArray(message.authorResidentId, simResidents),
            inArray(message.authorUserId, simUsers),
          ),
        ),
    },
    {
      label: 'expense shares',
      query: db
        .delete(expenseShare)
        .where(
          or(
            inArray(expenseShare.expenseId, simExpenses),
            inArray(expenseShare.residentId, simResidents),
          ),
        ),
    },
    {
      label: 'settlements',
      query: db
        .delete(settlement)
        .where(
          or(
            inArray(settlement.housingUnitId, simUnits),
            inArray(settlement.fromId, simResidents),
            inArray(settlement.toId, simResidents),
          ),
        ),
    },
    {
      label: 'expenses',
      query: db
        .delete(expense)
        .where(
          or(
            inArray(expense.housingUnitId, simUnits),
            inArray(expense.paidById, simResidents),
            inArray(expense.createdById, simResidents),
          ),
        ),
    },
    {
      label: 'survey invitations',
      query: db.delete(surveyInvitation).where(inArray(surveyInvitation.residentId, simResidents)),
    },
    {
      label: 'resident claim links',
      query: db
        .delete(residentClaimInvite)
        .where(inArray(residentClaimInvite.residentId, simResidents)),
    },
    {
      label: 'staff unit access',
      query: db
        .delete(staffUnit)
        .where(
          or(inArray(staffUnit.staffId, simUsers), inArray(staffUnit.housingUnitId, simUnits)),
        ),
    },
    {
      label: 'house events',
      query: db.delete(houseEvent).where(inArray(houseEvent.housingUnitId, simUnits)),
    },
    {
      label: 'placements',
      query: db
        .delete(placement)
        .where(
          or(
            inArray(placement.residentId, simResidents),
            inArray(placement.housingUnitId, simUnits),
          ),
        ),
    },
    {
      label: 'placement spots',
      query: db.delete(placementSpot).where(inArray(placementSpot.housingUnitId, simUnits)),
    },
    {
      // Sessions, scopes and the identity mapping cascade from the shared user.
      label: 'shared sign-in users of simulated identities',
      query: db.delete(sharedAuthUser).where(inArray(sharedAuthUser.id, simSharedUsers)),
    },
    {
      label: 'residents',
      query: db.delete(resident).where(eq(resident.isSimulated, true)),
    },
    {
      label: 'housing units',
      query: db.delete(housingUnit).where(eq(housingUnit.isSimulated, true)),
    },
    {
      label: 'persona users',
      query: db.delete(user).where(eq(user.isSimulated, true)),
    },
  ]
}

/** Run hooks of other streams, then every step, in one transaction. */
export async function resetSimulation(
  db: SimulationDb,
  hooks: readonly SimulationResetHook[],
  log: (message: string) => void,
): Promise<void> {
  await db.transaction(async (tx) => {
    const scoped = tx as unknown as SimulationDb
    for (const hook of hooks) {
      log(`reset hook: ${hook.name}`)
      await hook.run(scoped)
    }
    for (const step of resetSteps(scoped)) {
      await step.query
      log(`deleted simulated ${step.label}`)
    }
  })
}
