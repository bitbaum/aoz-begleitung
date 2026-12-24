/**
 * Loads what the coordination works with, once, for the /tandems page, the
 * home and the badge alike. The rules are in `attention.ts`.
 */
import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm'
import {
  db,
  tandem,
  tandemCheckIn,
  tandemMeeting,
  tandemPlan,
  tandemRequest,
  tandemVolunteer,
} from '@/lib/db'
import { residentIdInWorld, volunteerWorldFilter, type WorldViewer } from '@/lib/simulation/world'
import { RESIDENT_NAME_SELECT, residentName } from '@/lib/utils/resident-name'
import { tandemAttention, type AttentionItem } from './attention'
import { isUpcoming } from './plan'

export async function loadCoordination(viewer: WorldViewer) {
  const [volunteers, requests, tandems] = await Promise.all([
    db.query.tandemVolunteer.findMany({
      where: and(
        inArray(tandemVolunteer.status, ['APPLIED', 'VETTED', 'ACTIVE', 'PAUSED']),
        volunteerWorldFilter(viewer),
      ),
      orderBy: [desc(tandemVolunteer.createdAt)],
      with: { account: { columns: { createdAt: true, lastLoginAt: true } } },
    }),
    db.query.tandemRequest.findMany({
      where: and(
        eq(tandemRequest.status, 'OPEN'),
        residentIdInWorld(viewer, tandemRequest.residentId),
      ),
      orderBy: [asc(tandemRequest.createdAt)],
      with: {
        resident: { columns: RESIDENT_NAME_SELECT },
        tandems: { columns: { volunteerId: true, status: true } },
      },
    }),
    db.query.tandem.findMany({
      where: and(
        inArray(tandem.status, ['PROPOSED', 'ACTIVE']),
        residentIdInWorld(viewer, tandem.residentId),
      ),
      orderBy: [desc(tandem.createdAt)],
      with: {
        volunteer: { columns: { firstName: true, lastName: true, email: true, phone: true } },
        request: { columns: { shownName: true } },
        meetings: { columns: { metOn: true }, orderBy: [desc(tandemMeeting.metOn)] },
        plans: { where: isNull(tandemPlan.closedAt) },
        checkIns: { orderBy: [desc(tandemCheckIn.createdAt)] },
      },
    }),
  ])
  return { volunteers, requests, tandems }
}

export type Coordination = Awaited<ReturnType<typeof loadCoordination>>

export const pairName = (row: Coordination['tandems'][number]) =>
  `${row.request.shownName} und ${row.volunteer.firstName} ${row.volunteer.lastName}`

export function attentionOf(data: Coordination, now: Date): AttentionItem[] {
  return tandemAttention(
    {
      volunteers: data.volunteers.map((v) => ({
        id: v.id,
        name: `${v.firstName} ${v.lastName}`,
        status: v.status,
        createdAt: v.createdAt,
        introTalkOn: v.introTalkOn,
        vettedAt: v.vettedAt,
        accountSince: v.account?.createdAt ?? null,
        signedIn: Boolean(v.account?.lastLoginAt),
      })),
      requests: data.requests.map((r) => ({
        id: r.id,
        name: residentName(r.resident),
        createdAt: r.createdAt,
        proposed: r.tandems.some((t) => t.status === 'PROPOSED'),
      })),
      tandems: data.tandems.map((t) => ({
        id: t.id,
        name: pairName(t),
        status: t.status,
        createdAt: t.createdAt,
        startsOn: t.startsOn,
        lastMetOn: t.meetings[0]?.metOn ?? null,
        hasUpcoming: isUpcoming(t.plans[0], now),
        talkSince:
          t.checkIns.filter((c) => c.answer === 'TALK' && !c.handledAt).at(-1)?.createdAt ?? null,
      })),
    },
    now,
  )
}
