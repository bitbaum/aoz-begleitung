'use server'

import { BRAND } from '@/lib/config/brand'
import { and, eq, inArray } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'
import { getCurrentVolunteer, requirePermission } from '@/lib/auth'
import { issueClaimInvite, claimPath } from '@/lib/auth/claim-invites'
import { generateStaffCode } from '@/lib/auth/code-generation'
import { getClientIp } from '@/lib/auth/rate-limit'
import { attachInvitedEmail } from '@/lib/auth/shared/identity'
import { sharedAuthEnabled } from '@/lib/auth/shared/runtime'
import { logAudit } from '@/lib/audit'
import { getAppUrl } from '@/lib/config/app-url'
import type { TandemVolunteerStatusId } from '@/lib/config/tandem'
import {
  account,
  db,
  isUniqueViolation,
  tandem,
  tandemMeeting,
  tandemRequest,
  tandemVolunteer,
  user,
} from '@/lib/db'
import { sendEmail } from '@/lib/email/service'
import { tandemVolunteerWelcomeEmail } from '@/lib/email/templates'
import { logger } from '@/lib/logger'
import { getPortalResident } from '@/lib/portal-auth'
import {
  agree,
  checkMeetingNote,
  endTandem,
  mayLogMeeting,
  moveVolunteer,
  type TandemPartyId,
  type TandemState,
} from '@/lib/tandem/lifecycle'
import { explainPairing } from '@/lib/tandem/pairing'
import { isSendableBody, type MessageRow } from '@/lib/messaging/thread'
import { notifyTandemMessage } from '@/lib/notifications/tandem-messages'
import {
  appendTandemMessage,
  clientViewer,
  openThread,
  volunteerViewer,
} from '@/lib/tandem/messages'
import { memberParty, type TandemThreadViewer } from '@/lib/tandem/thread'
import { allowRegistration, parseRegistration, parseTandemRequest } from '@/lib/tandem/registration'
import {
  assertInWorld,
  inViewerWorld,
  WorldMismatchError,
  type WorldViewer,
} from '@/lib/simulation/world'

/**
 * Tandem actions (B15). Three audiences, each authorised on its own:
 *
 *  - the PUBLIC registers (rate-limited, no session);
 *  - the COORDINATION (`tandem:coordinate`) vets, proposes and may end;
 *  - the two PEOPLE in a tandem — the client through the portal session, the
 *    volunteer through their TANDEM account — say yes, say no, log a meeting,
 *    end it. Each may only touch a tandem they are in.
 *
 * Every refusal is returned as a CODE, never German prose, so the portal and
 * the public page render it in the reader's language.
 *
 * Two worlds: a volunteer carries its own `isSimulated`; a request and a
 * tandem belong to their client's world. The coordination only touches its
 * own world, and only pairs a client and a volunteer of the SAME world — so a
 * simulated volunteer's TANDEM account (simulated like its volunteer row) only
 * ever reaches simulated tandems. Public registration is real by default.
 */

export type TandemFormState = { ok?: boolean; error?: string }

const COORDINATION_PATHS = ['/tandems']
const CLIENT_PATHS = ['/portal/tandem']
const VOLUNTEER_PATHS = ['/freiwillig']

function revalidateAll() {
  ;[...COORDINATION_PATHS, ...CLIENT_PATHS, ...VOLUNTEER_PATHS].forEach((p) => revalidatePath(p))
}

// ── Public registration ─────────────────────────────────────────────────────

export async function registerTandemVolunteer(
  _prev: TandemFormState,
  formData: FormData,
): Promise<TandemFormState> {
  const ip = getClientIp({ headers: await headers() })
  if (!allowRegistration(ip)) return { ok: false, error: 'RATE_LIMITED' }

  const parsed = parseRegistration(formData)
  if (!parsed.success) return { ok: false, error: 'INVALID' }
  const { codeOfConduct: _consent, website: _honeypot, ...values } = parsed.data

  try {
    const [created] = await db
      .insert(tandemVolunteer)
      .values({ ...values, codeOfConductAcceptedAt: new Date() })
      .onConflictDoNothing()
      .returning({ id: tandemVolunteer.id })
    if (created) {
      await logAudit({
        action: 'CREATE',
        entity: 'TANDEM_VOLUNTEER',
        entityId: created.id,
        reason: 'Öffentliche Anmeldung',
      })
    }
  } catch (error) {
    logger.errorWithCause('Tandem registration failed', error)
    return { ok: false, error: 'FAILED' }
  }
  // The same answer whether or not the address was already registered: the
  // page must not tell a stranger who has signed up.
  revalidatePath('/tandems')
  return { ok: true }
}

// ── Coordination ─────────────────────────────────────────────────────────────

/** The volunteer, only if it is in the coordinator's world (else 'not found'). */
async function volunteerInWorld(viewer: WorldViewer, id: string) {
  const row = await db.query.tandemVolunteer.findFirst({ where: eq(tandemVolunteer.id, id) })
  return row && inViewerWorld(viewer, row) ? row : null
}

/** Notes the vetting steps. Records THAT a check was seen, never its content. */
export async function saveVolunteerVetting(formData: FormData): Promise<void> {
  const me = await requirePermission('tandem:coordinate')
  const id = String(formData.get('id') ?? '')
  const day = (key: string) => {
    const value = String(formData.get(key) ?? '')
    return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null
  }
  const checksDone = formData.getAll('checksDone').map(String)
  if (!(await volunteerInWorld(me, id))) throw new WorldMismatchError()
  await db
    .update(tandemVolunteer)
    .set({
      introTalkOn: day('introTalkOn'),
      codeOfConductSignedOn: day('codeOfConductSignedOn'),
      checksDone,
    })
    .where(eq(tandemVolunteer.id, id))
  await logAudit({
    action: 'UPDATE',
    entity: 'TANDEM_VOLUNTEER',
    entityId: id,
    userId: me.id,
    changes: { checksDone },
  })
  revalidatePath('/tandems')
}

/**
 * Moves a volunteer along the lifecycle. The first move to ACTIVE creates
 * their TANDEM account and emails a claim link — the existing claim mechanism,
 * so they set their own password and nobody else ever knows it.
 */
export async function moveTandemVolunteer(
  id: string,
  to: TandemVolunteerStatusId,
): Promise<{ ok: boolean; error?: string }> {
  const me = await requirePermission('tandem:coordinate')
  const row = await volunteerInWorld(me, id)
  if (!row) return { ok: false, error: 'NOT_FOUND' }

  const move = moveVolunteer(row.status, to, row.checksDone)
  if (!move.ok) return { ok: false, error: move.reason }

  let userId = row.userId
  if (to === 'ACTIVE' && !userId) {
    const provisioned = await provisionVolunteerAccount(row, me.id)
    if (!provisioned.ok) return { ok: false, error: provisioned.error }
    userId = provisioned.userId
  }
  if (userId) {
    // PAUSED switches the account off; ACTIVE switches it back on.
    await db
      .update(user)
      .set({ active: to === 'ACTIVE' })
      .where(eq(user.id, userId))
  }

  await db
    .update(tandemVolunteer)
    .set({
      status: to,
      userId,
      ...(to === 'VETTED' ? { vettedByUserId: me.id, vettedAt: new Date() } : {}),
    })
    .where(eq(tandemVolunteer.id, id))

  await logAudit({
    action: 'UPDATE',
    entity: 'TANDEM_VOLUNTEER',
    entityId: id,
    userId: me.id,
    changes: { status: to },
  })
  revalidatePath('/tandems')
  return { ok: true }
}

async function provisionVolunteerAccount(
  row: typeof tandemVolunteer.$inferSelect,
  coordinatorId: string,
): Promise<{ ok: true; userId: string } | { ok: false; error: string }> {
  try {
    const created = await db.transaction(async (tx) => {
      const [staffRow] = await tx
        .insert(user)
        .values({
          code: generateStaffCode(),
          name: `${row.firstName} ${row.lastName}`,
          role: 'TANDEM',
          // Stated, never inherited: a volunteer reaches nothing beyond its role.
          scope: 'OWN_DOMAIN',
          isSystemAdmin: false,
          active: true,
          // The account lives in its volunteer's world: a simulated volunteer
          // signs in as a simulated user and reaches only simulated tandems.
          isSimulated: row.isSimulated,
        })
        .returning({ id: user.id })
      if (!sharedAuthEnabled()) {
        await tx.insert(account).values({ email: row.email, userId: staffRow.id })
      }
      return staffRow
    })
    if (sharedAuthEnabled()) {
      const attached = await attachInvitedEmail('staff', created.id, row.email)
      if (attached !== 'attached') return { ok: false, error: 'EMAIL_TAKEN' }
    }

    const invite = await issueClaimInvite(created.id, coordinatorId)
    // A simulated volunteer's address is invented: never mail it.
    if (invite.ok && !row.isSimulated) {
      const { subject, html } = tandemVolunteerWelcomeEmail({
        firstName: row.firstName,
        link: `${getAppUrl()}${claimPath(invite.token)}`,
      })
      sendEmail([row.email], subject, html).catch((err) =>
        logger.errorWithCause('Tandem welcome email failed', err, { volunteerId: row.id }),
      )
    }
    return { ok: true, userId: created.id }
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, error: 'EMAIL_TAKEN' }
    logger.errorWithCause('Provisioning tandem volunteer failed', error, { volunteerId: row.id })
    return { ok: false, error: 'FAILED' }
  }
}

/**
 * Proposes a pair. The reasons are RECOMPUTED here from the two records — the
 * coordinator decides, but cannot propose a pair with no language in common
 * or nothing to teach, and the receipt stored is the server's, not the form's.
 */
export async function proposeTandem(
  requestId: string,
  volunteerId: string,
): Promise<{ ok: boolean; error?: string }> {
  const me = await requirePermission('tandem:coordinate')
  const [request, volunteer] = await Promise.all([
    db.query.tandemRequest.findFirst({ where: eq(tandemRequest.id, requestId) }),
    volunteerInWorld(me, volunteerId),
  ])
  if (!request || request.status !== 'OPEN' || !volunteer) return { ok: false, error: 'NOT_FOUND' }
  // Both people in the coordinator's world, so never a cross-world pair.
  try {
    await assertInWorld(me, { residentIds: [request.residentId] })
  } catch {
    return { ok: false, error: 'NOT_FOUND' }
  }

  const suggestion = explainPairing(request, volunteer)
  if (!suggestion) return { ok: false, error: 'NO_MATCH' }

  const open = await db.query.tandem.findFirst({
    where: and(
      eq(tandem.requestId, requestId),
      eq(tandem.volunteerId, volunteerId),
      inArray(tandem.status, ['PROPOSED', 'ACTIVE']),
    ),
    columns: { id: true },
  })
  if (open) return { ok: false, error: 'ALREADY_PROPOSED' }

  const [created] = await db
    .insert(tandem)
    .values({
      requestId,
      residentId: request.residentId,
      volunteerId,
      proposedByUserId: me.id,
      reasons: { reasons: suggestion.reasons, gaps: suggestion.gaps },
    })
    .returning({ id: tandem.id })
  await logAudit({ action: 'CREATE', entity: 'TANDEM', entityId: created.id, userId: me.id })
  revalidateAll()
  return { ok: true }
}

export async function endTandemAsCoordinator(tandemId: string): Promise<void> {
  const me = await requirePermission('tandem:coordinate')
  const row = await db.query.tandem.findFirst({
    where: eq(tandem.id, tandemId),
    columns: { residentId: true },
  })
  if (!row) return
  await assertInWorld(me, { residentIds: [row.residentId] })
  await applyEnd(tandemId, 'COORDINATOR')
}

// ── The two people in a tandem ───────────────────────────────────────────────

type Party = { kind: 'CLIENT'; residentId: string } | { kind: 'VOLUNTEER'; volunteerId: string }

async function currentParty(side: 'CLIENT' | 'VOLUNTEER'): Promise<Party | null> {
  if (side === 'CLIENT') {
    const me = await getPortalResident()
    return me ? { kind: 'CLIENT', residentId: me.id } : null
  }
  const volunteer = await getCurrentVolunteer()
  if (!volunteer) return null
  const row = await db.query.tandemVolunteer.findFirst({
    where: eq(tandemVolunteer.userId, volunteer.id),
    columns: { id: true },
  })
  return row ? { kind: 'VOLUNTEER', volunteerId: row.id } : null
}

/** The tandem, only if this party is in it. */
async function ownTandem(tandemId: string, party: Party) {
  const row = await db.query.tandem.findFirst({ where: eq(tandem.id, tandemId) })
  if (!row) return null
  const mine =
    party.kind === 'CLIENT'
      ? row.residentId === party.residentId
      : row.volunteerId === party.volunteerId
  return mine ? row : null
}

function stateOf(row: typeof tandem.$inferSelect): TandemState {
  return {
    status: row.status,
    clientAgreedAt: row.clientAgreedAt,
    volunteerAgreedAt: row.volunteerAgreedAt,
    startsOn: row.startsOn,
    reviewOn: row.reviewOn,
    endedAt: row.endedAt,
    endedBy: row.endedBy,
  }
}

async function applyEnd(tandemId: string, by: TandemPartyId) {
  const row = await db.query.tandem.findFirst({ where: eq(tandem.id, tandemId) })
  if (!row) return
  const next = endTandem(stateOf(row), by, new Date())
  if (!next) return
  await db.update(tandem).set(next).where(eq(tandem.id, tandemId))
  // No reason is asked, so none is logged — only that it ended and by whom.
  await logAudit({ action: 'END', entity: 'TANDEM', entityId: tandemId, changes: { endedBy: by } })
  revalidateAll()
}

/** Yes or no to a proposal, from either side. A "no" ends it; no reason asked. */
export async function answerTandem(
  side: 'CLIENT' | 'VOLUNTEER',
  tandemId: string,
  yes: boolean,
): Promise<{ ok: boolean; error?: string }> {
  const party = await currentParty(side)
  if (!party) return { ok: false, error: 'SIGNED_OUT' }
  const row = await ownTandem(tandemId, party)
  if (!row) return { ok: false, error: 'NOT_YOURS' }

  if (!yes) {
    await applyEnd(tandemId, side)
    return { ok: true }
  }
  const next = agree(stateOf(row), side, new Date())
  if (!next) return { ok: false, error: 'NOT_OPEN' }
  await db.update(tandem).set(next).where(eq(tandem.id, tandemId))
  if (next.status === 'ACTIVE') {
    await db
      .update(tandemRequest)
      .set({ status: 'PAIRED' })
      .where(eq(tandemRequest.id, row.requestId))
  }
  await logAudit({
    action: 'UPDATE',
    entity: 'TANDEM',
    entityId: tandemId,
    changes: { agreed: side, status: next.status },
  })
  revalidateAll()
  return { ok: true }
}

/** Either side, any time, no reason. */
export async function endOwnTandem(side: 'CLIENT' | 'VOLUNTEER', tandemId: string): Promise<void> {
  const party = await currentParty(side)
  if (!party) return
  if (!(await ownTandem(tandemId, party))) return
  await applyEnd(tandemId, side)
}

export async function logTandemMeeting(
  _prev: TandemFormState,
  formData: FormData,
): Promise<TandemFormState> {
  const side = formData.get('side') === 'VOLUNTEER' ? 'VOLUNTEER' : 'CLIENT'
  const party = await currentParty(side)
  if (!party) return { ok: false, error: 'SIGNED_OUT' }
  const row = await ownTandem(String(formData.get('tandemId') ?? ''), party)
  if (!row) return { ok: false, error: 'NOT_YOURS' }
  if (!mayLogMeeting(row)) return { ok: false, error: 'NOT_ACTIVE' }

  const metOn = String(formData.get('metOn') ?? '')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(metOn)) return { ok: false, error: 'INVALID' }
  const note = checkMeetingNote(String(formData.get('note') ?? ''))
  if (!note.ok) return { ok: false, error: note.reason }

  await db
    .insert(tandemMeeting)
    .values({ tandemId: row.id, metOn, note: note.note, loggedBy: side })
  revalidateAll()
  return { ok: true }
}

// ── The pair thread ──────────────────────────────────────────────────────────

/** The signed-in member as a thread viewer (their world included), or null. */
async function threadViewerOf(party: Party): Promise<TandemThreadViewer | null> {
  if (party.kind === 'CLIENT') return clientViewer(party.residentId)
  const volunteer = await getCurrentVolunteer()
  return volunteer ? volunteerViewer(volunteer.id) : null
}

/**
 * A message from one member of an ACTIVE tandem to the other. Only the two
 * members may write; a coordinator reads in the staff area and has no way in
 * here (`currentParty` resolves only a client or a volunteer). The access rule
 * also checks the world: a /demo persona cannot reach a real pair, nor the
 * reverse. Mails the other member at most once a day.
 */
export async function sendTandemMessage(
  side: 'CLIENT' | 'VOLUNTEER',
  tandemId: string,
  body: string,
): Promise<{ ok: true; message: MessageRow } | { ok: false; error: string }> {
  const party = await currentParty(side)
  if (!party) return { ok: false, error: 'SIGNED_OUT' }
  const viewer = await threadViewerOf(party)
  const author = viewer ? memberParty(viewer) : null
  if (!viewer || !author) return { ok: false, error: 'SIGNED_OUT' }
  if (typeof body !== 'string' || !isSendableBody(body)) return { ok: false, error: 'INVALID' }

  const thread = await openThread(String(tandemId), viewer)
  if (!thread || thread.access !== 'write') return { ok: false, error: 'NOT_YOURS' }

  const message = await appendTandemMessage(thread.subject.id, author, body)
  // The mail is a courtesy: a failure to send must not fail the message.
  notifyTandemMessage(thread.subject, side).catch((error) =>
    logger.errorWithCause('Tandem message mail failed', error, { tandemId: thread.subject.id }),
  )
  revalidatePath('/portal/tandem')
  revalidatePath('/freiwillig')
  return { ok: true, message }
}

// ── The client's request ─────────────────────────────────────────────────────

export async function createTandemRequest(
  _prev: TandemFormState,
  formData: FormData,
): Promise<TandemFormState> {
  const me = await getPortalResident()
  if (!me) return { ok: false, error: 'SIGNED_OUT' }
  const parsed = parseTandemRequest(formData)
  if (!parsed.success) return { ok: false, error: 'INVALID' }

  const open = await db.query.tandemRequest.findFirst({
    where: and(eq(tandemRequest.residentId, me.id), eq(tandemRequest.status, 'OPEN')),
    columns: { id: true },
  })
  if (open) return { ok: false, error: 'ALREADY_OPEN' }

  const [created] = await db
    .insert(tandemRequest)
    .values({ ...parsed.data, residentId: me.id })
    .returning({ id: tandemRequest.id })
  await logAudit({
    action: 'CREATE',
    entity: 'TANDEM_REQUEST',
    entityId: created.id,
    reason: `Von der ${BRAND.clientTerm} selbst erfasst`,
  })
  revalidateAll()
  return { ok: true }
}

/** Withdrawing also ends any proposal still waiting on it. */
export async function withdrawTandemRequest(requestId: string): Promise<void> {
  const me = await getPortalResident()
  if (!me) return
  const request = await db.query.tandemRequest.findFirst({
    where: and(eq(tandemRequest.id, requestId), eq(tandemRequest.residentId, me.id)),
    columns: { id: true },
  })
  if (!request) return
  await db.update(tandemRequest).set({ status: 'WITHDRAWN' }).where(eq(tandemRequest.id, requestId))
  const pending = await db.query.tandem.findMany({
    where: and(eq(tandem.requestId, requestId), eq(tandem.status, 'PROPOSED')),
    columns: { id: true },
  })
  for (const { id } of pending) await applyEnd(id, 'CLIENT')
  revalidateAll()
}

// ── Form entry points (a `<form action>` takes FormData and returns nothing) ──

function sideOf(formData: FormData): 'CLIENT' | 'VOLUNTEER' {
  return formData.get('side') === 'VOLUNTEER' ? 'VOLUNTEER' : 'CLIENT'
}

export async function answerTandemForm(formData: FormData): Promise<void> {
  await answerTandem(
    sideOf(formData),
    String(formData.get('tandemId') ?? ''),
    formData.get('answer') === 'yes',
  )
}

export async function endOwnTandemForm(formData: FormData): Promise<void> {
  await endOwnTandem(sideOf(formData), String(formData.get('tandemId') ?? ''))
}

export async function withdrawTandemRequestForm(formData: FormData): Promise<void> {
  await withdrawTandemRequest(String(formData.get('requestId') ?? ''))
}

export async function proposeTandemForm(formData: FormData): Promise<void> {
  await proposeTandem(
    String(formData.get('requestId') ?? ''),
    String(formData.get('volunteerId') ?? ''),
  )
}

export async function moveTandemVolunteerForm(formData: FormData): Promise<void> {
  const to = String(formData.get('to') ?? '') as TandemVolunteerStatusId
  await moveTandemVolunteer(String(formData.get('id') ?? ''), to)
}

export async function endTandemAsCoordinatorForm(formData: FormData): Promise<void> {
  await endTandemAsCoordinator(String(formData.get('tandemId') ?? ''))
}
