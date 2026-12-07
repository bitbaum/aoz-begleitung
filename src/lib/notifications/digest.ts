/**
 * B9 — the weekly digest, one per staff member with a confirmed address:
 * what changed for MY clients / my desk this week, as counts and links.
 *
 * Never a sensitive fact in the mail: no names, no insurer, no permit letter
 * — only "3 new interests", with a link into the product, where the reader's
 * permissions decide again what they may open. An empty week sends nothing.
 *
 * Sections are a registry. The core ones are computed here; streams that own
 * other queues (client-found listings, open inspections) plug in a section of
 * the same shape — see the TODO slots in DIGEST_SECTIONS.
 */
import { and, eq, gte, inArray } from 'drizzle-orm'
import type { MailBlock } from '@bitbaum/mail-kit'
import { hasPermission } from '@/lib/auth/role-policy'
import { BRAND } from '@/lib/config/brand'
import { getAppUrl } from '@/lib/config/app-url'
import type { CareRoleId } from '@/lib/config/care'
import { ROLE_LABELS } from '@/lib/constants/labels'
import { careAssignment, db, opportunityApplication, resident, user } from '@/lib/db'
import { expiringFacts } from '@/lib/client-facts/renewals'
import { mayReadFact } from '@/lib/client-facts/policy'
import type { StaffCapabilities } from '@/lib/auth/role-policy'
import { deliverPersonal, type DeliveryOutcome } from './deliver'
import { isoWeekKey, NOTIFICATION_LISTS } from './lists'

const WEEK_MS = 7 * 24 * 60 * 60 * 1000
/** A fact inside this many days is worth a line in the week's digest. */
export const DIGEST_EXPIRY_DAYS = 30

/** The staff member a digest is for, with the facts its sections need. */
export interface DigestReader extends StaffCapabilities {
  id: string
  name: string
  /** Real, served clients this person holds a care seat for (all of them with ALL_DOMAINS). */
  clientIds: readonly string[]
  /** Their seat role per client, for per-kind fact rules. */
  seatsByClient: ReadonlyMap<string, readonly CareRoleId[]>
}

export interface DigestLine {
  key: string
  label: string
  count: number
  /** Path inside the product; made absolute when rendered. */
  href: string
}

export interface DigestSection {
  key: string
  /** Whether this reader's role has this queue at all (a permission, never a role name). */
  appliesTo: (reader: DigestReader) => boolean
  count: (reader: DigestReader, now: Date) => Promise<number>
  label: string
  href: string
}

export const DIGEST_SECTIONS: DigestSection[] = [
  {
    key: 'interest',
    label: 'Neues Interesse Ihrer Klient*innen an Angeboten',
    href: '/opportunities',
    appliesTo: (reader) => hasPermission(reader, 'opportunities:read'),
    async count(reader, now) {
      if (reader.clientIds.length === 0) return 0
      return db.$count(
        opportunityApplication,
        and(
          inArray(opportunityApplication.residentId, [...reader.clientIds]),
          gte(opportunityApplication.createdAt, new Date(now.getTime() - WEEK_MS)),
        ),
      )
    },
  },
  {
    key: 'expiring',
    label: `Versicherungen und Bewilligungen, die in ${DIGEST_EXPIRY_DAYS} Tagen ablaufen`,
    href: '/residents',
    appliesTo: (reader) => hasPermission(reader, 'clientFacts:read'),
    async count(reader, now) {
      const mine = new Set(reader.clientIds)
      const facts = await expiringFacts(now)
      return facts.filter(
        (fact) =>
          mine.has(fact.resident.id) &&
          fact.status !== 'REJECTED' &&
          fact.daysLeft <= DIGEST_EXPIRY_DAYS &&
          mayReadFact(fact.kind, {
            scope: reader.scope,
            seatsForClient: reader.seatsByClient.get(fact.resident.id) ?? [],
          }),
      ).length
    },
  },
  // TODO(integrator): client-found listings (stream S4) —
  //   { key: 'client-listings', label: 'Von Klient*innen gefundene Inserate', href: '<S4 page>',
  //     appliesTo: (r) => hasPermission(r, '<S4 permission>'), count: <S4 counter>(reader, now) }
  // TODO(integrator): open inspections (stream S3) —
  //   { key: 'inspections', label: 'Offene Wohnungsabnahmen', href: '<S3 page>',
  //     appliesTo: (r) => hasPermission(r, '<S3 permission>'), count: <S3 counter>(reader, now) }
]

/** Pure: the mail for a week's lines, or null when there is nothing to say. */
export function composeDigest(
  reader: Pick<DigestReader, 'name' | 'role' | 'isSystemAdmin'>,
  lines: readonly DigestLine[],
  appUrl: string,
): { subject: string; heading: string; preheader: string; blocks: MailBlock[] } | null {
  const shown = lines.filter((line) => line.count > 0)
  if (shown.length === 0) return null
  const total = shown.reduce((sum, line) => sum + line.count, 0)
  const desk = reader.isSystemAdmin ? 'Admin' : (ROLE_LABELS[reader.role] ?? reader.role)
  return {
    // Counts only: a subject is read on a lock screen.
    subject: `Ihre Woche in ${BRAND.productName}: ${total} ${total === 1 ? 'Punkt' : 'Punkte'}`,
    heading: `Ihre Woche — ${desk}`,
    preheader: `${total} ${total === 1 ? 'Punkt wartet' : 'Punkte warten'} auf Sie.`,
    blocks: [
      { type: 'paragraph', text: `Guten Tag ${reader.name}, das hat sich diese Woche getan:` },
      ...shown.map((line): MailBlock => ({
        type: 'link',
        label: `${line.count} — ${line.label}`,
        url: `${appUrl}${line.href}`,
      })),
      { type: 'button', label: 'Zum Eingang', url: `${appUrl}/` },
    ],
  }
}

/** Every real, active staff member, with their served caseload. */
export async function loadDigestReaders(): Promise<DigestReader[]> {
  const staff = await db.query.user.findMany({
    where: and(eq(user.active, true), eq(user.isSimulated, false)),
    columns: { id: true, name: true, role: true, scope: true, isSystemAdmin: true },
  })
  if (staff.length === 0) return []
  const served = await db.query.resident.findMany({
    where: and(eq(resident.isSimulated, false), eq(resident.isPlaceholder, false)),
    columns: { id: true },
  })
  const servedIds = served.map((row) => row.id)
  const servedSet = new Set(servedIds)
  const seats = await db.query.careAssignment.findMany({
    where: inArray(
      careAssignment.staffId,
      staff.map((s) => s.id),
    ),
    columns: { staffId: true, residentId: true, role: true },
  })
  return staff.map((member) => {
    const allDomains = member.isSystemAdmin || member.scope === 'ALL_DOMAINS'
    const seatsByClient = new Map<string, CareRoleId[]>()
    for (const seat of seats) {
      if (seat.staffId !== member.id || !servedSet.has(seat.residentId)) continue
      seatsByClient.set(seat.residentId, [...(seatsByClient.get(seat.residentId) ?? []), seat.role])
    }
    return {
      ...member,
      scope: allDomains ? 'ALL_DOMAINS' : member.scope,
      isSimulated: false,
      clientIds: allDomains ? servedIds : [...seatsByClient.keys()],
      seatsByClient,
    }
  })
}

/** Send this week's digests. Returns how many went out, per outcome. */
export async function sendWeeklyDigests(
  now: Date,
): Promise<Partial<Record<DeliveryOutcome, number>>> {
  const outcomes: Partial<Record<DeliveryOutcome, number>> = {}
  const appUrl = getAppUrl()
  for (const reader of await loadDigestReaders()) {
    const lines: DigestLine[] = []
    for (const section of DIGEST_SECTIONS) {
      if (!section.appliesTo(reader)) continue
      lines.push({
        key: section.key,
        label: section.label,
        href: section.href,
        count: await section.count(reader, now),
      })
    }
    const mail = composeDigest(reader, lines, appUrl)
    if (!mail) continue
    const outcome = await deliverPersonal({
      subscriber: { kind: 'staff', id: reader.id },
      list: NOTIFICATION_LISTS.digest,
      periodKey: isoWeekKey(now),
      subject: mail.subject,
      content: {
        lang: 'de',
        preheader: mail.preheader,
        heading: mail.heading,
        blocks: mail.blocks,
        footer: {
          reason: `Sie erhalten diese Übersicht, weil Sie ein Konto bei ${BRAND.productName} haben.`,
        },
      },
      unsubscribeLabel: 'Wochenübersicht abbestellen',
    })
    outcomes[outcome] = (outcomes[outcome] ?? 0) + 1
  }
  return outcomes
}
