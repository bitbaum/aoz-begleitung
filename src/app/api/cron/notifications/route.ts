/**
 * Daily cron endpoint for email notifications.
 * Authenticated via Bearer token (CRON_SECRET).
 *
 * Checks for:
 * 1. Overdue incident follow-ups (MEDIUM/HIGH/CRITICAL, past nextFollowUpDate)
 * 2. Overdue resident check-ins (based on support level thresholds)
 * 3. The AOZ rule catalog (idempotent reconcile — the feature is inert without it)
 * 4. House decisions whose discussion/voting window has elapsed, and conflict
 *    agreements whose review date passed without anyone checking them
 * 5. Insurances and permits crossing a renewal milestone
 * 6. Personal mail (B9/B10): each client's own expiry reminder, in their
 *    language, daily on the milestone days; and on Mondays (UTC) the weekly
 *    digest per staff member. No timer of its own — it rides on this route's
 *    existing daily 08:00 UTC timer on the box (loki install-app-crons.sh,
 *    row `aoz-wohnen|4008|*-*-* 08:00:00|/api/cron/notifications`). Shared
 *    staff mail (`notifyStaff`) above stays the fallback.
 *
 * Every count that reaches a real inbox is REAL-world only: the queries live
 * in `lib/notifications/staff-alerts.ts` (pinned by its world test), and the
 * renewal/expiry/digest builders read with no viewer, which means real.
 * This route itself queries no person-linked table.
 */
import { BRAND } from '@/lib/config/brand'

import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { sql } from 'drizzle-orm'
import {
  notifyStaff,
  incidentFollowUpReminder,
  checkInReminder,
  renewalReminder,
} from '@/lib/email'
import { expiringFacts, isMilestoneDay } from '@/lib/client-facts/renewals'
import { logger } from '@/lib/logger'
import { DISPLAY_LIMITS } from '@/lib/config/thresholds'
import { advanceDueProposals, expireStaleAgreements } from '@/lib/governance/lifecycle'
import { syncOrgRules } from '@/lib/governance/sync-org-rules'
import { AGREEMENT_CONFIG } from '@/lib/config/conflict-resolution'
import { sendWeeklyDigests } from '@/lib/notifications/digest'
import { sendFreizeitDigests } from '@/lib/notifications/freizeit-digest'
import { sendExpiryReminders } from '@/lib/notifications/expiry-reminders'
import { isDigestDay } from '@/lib/notifications/lists'
import { overdueCheckIns, overdueIncidentFollowUps } from '@/lib/notifications/staff-alerts'
import { sendTandemReminders } from '@/lib/notifications/tandem-reminders'
import { gatherLeads } from '@/lib/leads/gather'
import { runChoreDay } from '@/lib/chores/reminders'

// Route timeout for this cron run. Default is 10s; raise so the
// batched query + email send don't get killed mid-flight at scale.
export const maxDuration = 60

/**
 * Stable integer derived from the cron name; pg_advisory_lock uses a bigint
 * key so two concurrent runs of this same cron name can't double-send.
 * Distinct cron jobs should use distinct names.
 */
const CRON_LOCK_KEY = 7283419021 // hash of 'cron/notifications', see comment

export async function GET(request: Request) {
  // Auth: verify Bearer token matches CRON_SECRET
  const authHeader = request.headers.get('authorization')
  const cronSecret = process.env.CRON_SECRET
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // Postgres advisory lock — non-blocking, session-scoped. If another
  // invocation of this same cron is already running on the same DB, this
  // call returns false and we bail. Prevents overlapping-run double-sends.
  const { rows: lockRows } = await db.execute(sql`
    SELECT pg_try_advisory_lock(${CRON_LOCK_KEY}) AS ok
  `)
  const lockResult = lockRows as unknown as Array<{ ok: boolean }>
  if (!lockResult[0]?.ok) {
    logger.warn('cron/notifications skipped: another run already in progress')
    return NextResponse.json({ skipped: true, reason: 'lock-held' })
  }

  const results = {
    incidents: 0,
    checkIns: 0,
    orgRulesCreated: 0,
    orgRulesAmended: 0,
    proposalsOpened: 0,
    proposalsClosed: 0,
    agreementsExpired: 0,
    renewals: 0,
    personalReminders: {} as Record<string, number>,
    digests: {} as Record<string, number>,
    freizeit: {} as Record<string, number>,
    tandem: {} as Record<string, number>,
    jobLeads: {} as Record<string, number>,
    chores: null as Awaited<ReturnType<typeof runChoreDay>> | null,
    errors: [] as string[],
  }

  try {
    // 1. Overdue incident follow-ups — real world only (staff-alerts.ts).
    const overdueIncidents = await overdueIncidentFollowUps(new Date())

    if (overdueIncidents.length > 0) {
      const template = incidentFollowUpReminder(
        overdueIncidents.map((i) => ({
          id: i.id,
          description: i.description.slice(0, DISPLAY_LIMITS.emailSummary),
          severity: i.severity,
          housingUnitCode: i.housingUnit.code,
          nextFollowUpDate: i.nextFollowUpDate!,
        })),
      )
      const sent = await notifyStaff(template.subject, template.html)
      if (sent) results.incidents = overdueIncidents.length
    }

    // 2. Overdue resident check-ins — real, served residents only.
    const overdueResidents = await overdueCheckIns()

    if (overdueResidents.length > 0) {
      const template = checkInReminder(overdueResidents)
      const sent = await notifyStaff(template.subject, template.html)
      if (sent) results.checkIns = overdueResidents.length
    }

    // 2b. Insurances and permits crossing a renewal milestone.
    //
    // The original complaint this whole feature answers is "my insurance has to
    // be extended every six months, and for that I need to write my Betreuerin."
    // Recording the date let a client SEE it and put it on two staff pages —
    // but a date only prevents a lapse if it reaches someone who is not
    // already looking. `isMilestoneDay` was written for exactly this daily
    // check and, until now, was called by nothing: the cooldown rule for a
    // reminder that never fired.
    //
    // REJECTED facts are skipped. A staff member who rejected an entry has
    // said it is wrong; nagging about its expiry date is nagging about a date
    // nobody believes.
    const dueFacts = (await expiringFacts(new Date())).filter(
      (fact) => fact.status !== 'REJECTED' && isMilestoneDay(fact.daysLeft),
    )

    if (dueFacts.length > 0) {
      const soonest = Math.min(...dueFacts.map((fact) => fact.daysLeft))
      const template = renewalReminder(dueFacts.length, soonest)
      const sent = await notifyStaff(template.subject, template.html)
      if (sent) results.renewals = dueFacts.length
    }
    // 2c. Personal mail. Each part is isolated: a failing digest must not
    // cost a client their reminder, nor stop the rule sync below.
    try {
      const now = new Date()
      results.personalReminders = await sendExpiryReminders(now)
      if (isDigestDay(now)) results.digests = await sendWeeklyDigests(now)
    } catch (personalError) {
      logger.errorWithCause('Personal notifications failed', personalError)
      results.errors.push('personal-notifications')
    }

    // 2c'. The clients' weekly Freizeit mail (F4), isolated the same way.
    try {
      const now = new Date()
      if (isDigestDay(now)) results.freizeit = await sendFreizeitDigests(now)
    } catch (freizeitError) {
      logger.errorWithCause('Freizeit digest failed', freizeitError)
      results.errors.push('freizeit')
    }

    // 2c''. The tandem pairs: a meeting tomorrow, "how is it going?" today.
    try {
      results.tandem = await sendTandemReminders(new Date())
    } catch (tandemError) {
      logger.errorWithCause('Tandem reminders failed', tandemError)
      results.errors.push('tandem')
    }

    // 2c'''. New jobs from the public lists, for the job coach to say yes to.
    try {
      results.jobLeads = await gatherLeads(new Date())
    } catch (leadsError) {
      logger.errorWithCause('Reading the job lists failed', leadsError)
      results.errors.push('job-leads')
    }

    // 2d. Standing household tasks: rounds missed / handed on / created for
    // every flat, then the holder's reminder (due today, once when overdue).
    // Isolated like 2c: chores must not cost anyone their other mail.
    try {
      results.chores = await runChoreDay(new Date())
    } catch (choreError) {
      logger.errorWithCause('Chore rounds failed', choreError)
      results.errors.push('chores')
    }

    // 3. Reconcile the AOZ rule catalog. Reference data, not demo data: without
    // it the whole rules feature is inert (no topics to legislate on, an empty
    // rule book), and relying on someone remembering to press a button in the
    // admin UI is how a database ends up silently missing it. Idempotent, so
    // this is a no-op on every run that changes nothing.
    const ruleSync = await syncOrgRules(db)
    results.orgRulesCreated = ruleSync.created
    results.orgRulesAmended = ruleSync.amended
    if (ruleSync.created > 0 || ruleSync.amended > 0) {
      logger.info(`${BRAND.orgName} rule catalog reconciled`, {
        created: ruleSync.created,
        amended: ruleSync.amended,
        amendedKeys: ruleSync.amendedKeys,
      })
    }

    // 4. Move house decisions through their lifecycle and expire unreviewed
    // agreements. Both also happen lazily when someone opens the relevant page,
    // but a decision must reach its outcome even if nobody looks — and an
    // agreement nobody reviewed must not silently pass for one that worked.
    const lifecycle = await advanceDueProposals(new Date())
    results.proposalsOpened = lifecycle.opened
    results.proposalsClosed = lifecycle.closed
    results.agreementsExpired = await expireStaleAgreements(
      new Date(),
      AGREEMENT_CONFIG.expiryGraceDays,
    )
  } catch (error) {
    logger.errorWithCause('Cron notification error', error)
    results.errors.push(error instanceof Error ? error.message : 'Unknown error')
  } finally {
    // Release the advisory lock. Failure here is logged but never thrown,
    // so it can't mask the original error.
    try {
      await db.execute(sql`SELECT pg_advisory_unlock(${CRON_LOCK_KEY})`)
    } catch (unlockErr) {
      logger.errorWithCause('Failed to release cron advisory lock', unlockErr)
    }
  }

  return NextResponse.json({
    success: true,
    timestamp: new Date().toISOString(),
    ...results,
  })
}
