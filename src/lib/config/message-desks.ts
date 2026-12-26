/**
 * The conversations a client can have with the team.
 *
 * TEAM is the household conversation: whatever a person writes about their
 * home, their health, their papers. Betreuung and Sozialarbeit read it.
 * The other desks are one specialist each, about their own subject only, so a
 * client and their job coach can write to each other without the job coach
 * ever reading the household conversation.
 */
import { hasPermission, type StaffCapabilities } from '@/lib/auth/role-policy'
import { canWriteCareDomain, type CareRoleId } from './care'

export const DIRECT_DESKS = ['JOB', 'VOLUNTEERING'] as const satisfies readonly CareRoleId[]
export type DirectDesk = (typeof DIRECT_DESKS)[number]

export const TEAM_DESK = 'TEAM'
export const MESSAGE_DESKS = [TEAM_DESK, ...DIRECT_DESKS] as const
export type MessageDesk = (typeof MESSAGE_DESKS)[number]

/** Null for anything that is not a desk, so a made-up address opens nothing. */
export function parseMessageDesk(raw: unknown): MessageDesk | null {
  return MESSAGE_DESKS.find((desk) => desk === raw) ?? null
}

export function isDirectDesk(desk: string): desk is DirectDesk {
  return (DIRECT_DESKS as readonly string[]).includes(desk)
}

/** Where a message to the holder of this care seat goes. */
export function deskOfSeat(seat: CareRoleId): MessageDesk {
  return isDirectDesk(seat) ? seat : TEAM_DESK
}

/** The desks this colleague may open at all; which clients is the query's part. */
export function readableDesks(viewer: StaffCapabilities): MessageDesk[] {
  if (!hasPermission(viewer, 'messages:desk')) return []
  return MESSAGE_DESKS.filter((desk) =>
    isDirectDesk(desk) ? canWriteCareDomain(viewer, desk) : hasPermission(viewer, 'messages:read'),
  )
}

/** The conversation this colleague means when none is named. */
export function defaultDesk(viewer: StaffCapabilities): MessageDesk | null {
  return readableDesks(viewer)[0] ?? null
}

/** The staff page of one conversation. */
export function deskHref(residentId: string, desk: MessageDesk): string {
  return desk === TEAM_DESK ? `/messages/${residentId}` : `/messages/${residentId}?desk=${desk}`
}
