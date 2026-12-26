import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { requireStaffAuth } from '@/lib/auth'
import { logAudit } from '@/lib/audit'
import { logger } from '@/lib/logger'
import { ERROR_MESSAGES } from '@/lib/constants/error-messages'
import {
  appendMessage,
  findMessageResident,
  getOrCreateThread,
  openAsTeam,
} from '@/lib/messaging/queries'
import {
  parseMessageDesk,
  readableDesks,
  TEAM_DESK,
  type MessageDesk,
} from '@/lib/config/message-desks'
import { messageForMember } from '@/lib/messaging/conversation'
import { isSendableBody, MESSAGE_BODY_MAX_LENGTH } from '@/lib/messaging/thread'

/**
 * The staff side of one resident's conversation.
 *
 * Addressed by RESIDENT id rather than thread id, because that is what staff
 * actually have in hand — they are looking at a person, not a conversation
 * record — and it removes any way to reach a thread whose owner you did not
 * mean to open.
 */

/** The conversation the address names; without one it is the team's. */
function deskOf(request: NextRequest): MessageDesk | null {
  const raw = request.nextUrl.searchParams.get('desk')
  return raw === null ? TEAM_DESK : parseMessageDesk(raw)
}

const replySchema = z.object({
  body: z.string().trim().min(1).max(MESSAGE_BODY_MAX_LENGTH),
  replyToId: z.string().max(64).nullish(),
})

export async function GET(
  request: NextRequest,
  props: { params: Promise<{ residentId: string }> },
) {
  const params = await props.params
  // `requireStaffAuth` throws when there is no session; the middleware has
  // already turned anonymous requests away, so this is the second gate rather
  // than the first.
  let staff
  try {
    staff = await requireStaffAuth()
  } catch {
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.NOT_AUTHENTICATED },
      { status: 401 },
    )
  }

  // Denied here as well as in the query: a job coach asking for the household
  // conversation learns nothing about the resident, not even that they exist.
  const desk = deskOf(request)
  if (!desk || !readableDesks(staff).includes(desk)) {
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.INSUFFICIENT_PERMISSIONS },
      { status: 403 },
    )
  }

  try {
    const resident = await findMessageResident(params.residentId, desk, staff)
    if (!resident) {
      return NextResponse.json(
        { success: false, error: ERROR_MESSAGES.RESIDENT_NOT_FOUND },
        { status: 404 },
      )
    }
    const { conversation } = await openAsTeam(resident, desk, staff)

    return NextResponse.json({ success: true, data: { conversation } })
  } catch (error) {
    logger.errorWithCause('Failed to load staff message thread', error)
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.SESSION_ERROR },
      { status: 500 },
    )
  }
}

export async function POST(
  request: NextRequest,
  props: { params: Promise<{ residentId: string }> },
) {
  const params = await props.params
  let staff
  try {
    staff = await requireStaffAuth()
  } catch {
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.NOT_AUTHENTICATED },
      { status: 401 },
    )
  }

  // Denied here as well as in the query: a job coach asking for the household
  // conversation learns nothing about the resident, not even that they exist.
  const desk = deskOf(request)
  if (!desk || !readableDesks(staff).includes(desk)) {
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.INSUFFICIENT_PERMISSIONS },
      { status: 403 },
    )
  }

  let body: string
  let replyToId: string | null
  try {
    const parsed = replySchema.safeParse(await request.json())
    if (!parsed.success || !isSendableBody(parsed.data.body)) {
      return NextResponse.json(
        { success: false, error: ERROR_MESSAGES.INVALID_INPUT },
        { status: 400 },
      )
    }
    body = parsed.data.body
    replyToId = parsed.data.replyToId ?? null
  } catch {
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.INVALID_INPUT },
      { status: 400 },
    )
  }

  try {
    if (!(await findMessageResident(params.residentId, desk, staff))) {
      return NextResponse.json(
        { success: false, error: ERROR_MESSAGES.RESIDENT_NOT_FOUND },
        { status: 404 },
      )
    }
    const thread = await getOrCreateThread(params.residentId, desk)
    const message = await appendMessage({
      threadId: thread.id,
      party: { kind: 'staff', userId: staff.id },
      body,
      replyToId,
    })

    // Audited: a staff message to a resident is an official contact, and
    // "who told them that" has to be answerable later.
    await logAudit({
      action: 'CREATE',
      entity: 'MESSAGE',
      entityId: message.id,
      changes: { residentId: params.residentId, desk, by: staff.name },
    })

    return NextResponse.json({ success: true, data: { message: messageForMember(message) } })
  } catch (error) {
    logger.errorWithCause('Failed to send staff message', error)
    return NextResponse.json(
      { success: false, error: ERROR_MESSAGES.SESSION_ERROR },
      { status: 500 },
    )
  }
}
