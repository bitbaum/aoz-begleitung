import type { Metadata } from 'next'

import {
  db,
  clientHealthContact,
  clientLegalContact,
  clientInsurance,
  clientPermit,
  directoryEntry,
  resident,
} from '@/lib/db'
import { and, asc, desc, eq, inArray } from 'drizzle-orm'
import { HEALTH_CONTACT_KINDS, INSURANCE_KINDS, LEGAL_CONTACT_KINDS } from '@/lib/config/directory'
import { directoryKindLabel } from '@/lib/i18n/community-labels'

import { ClientFactsBoard } from '@/components/portal/ClientFactsBoard'
import { getRequestTranslator } from '@/lib/i18n/request'
import { requireResidentCookie } from '@/lib/portal-auth'
import { PortalWhoHelps } from '@/components/portal/PortalWhoHelps'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getRequestTranslator()
  return { title: t('documents.title') }
}

/**
 * Meine Unterlagen — the facts a client used to have to ask for.
 *
 * Deliberately reached through the resident CODE rather than `getPortalAuth`,
 * which requires an ACTIVE PLACEMENT. Insurance and a permit belong to the
 * person, not to the flat: someone between placements still has both, and is
 * arguably the person who most needs them in one place. Every other portal
 * page is unit-scoped because it is about living together; this one is not.
 */
export default async function PortalDocumentsPage() {
  const residentCode = await requireResidentCookie('/login')
  const { t, locale } = await getRequestTranslator()

  const me = await db.query.resident.findFirst({
    where: eq(resident.code, residentCode),
    columns: { id: true },
  })
  if (!me) return null

  const [insurances, contacts, legalContacts, permit, directoryRows] = await Promise.all([
    db.query.clientInsurance.findMany({
      where: eq(clientInsurance.residentId, me.id),
      orderBy: [desc(clientInsurance.createdAt)],
    }),
    db.query.clientHealthContact.findMany({
      where: eq(clientHealthContact.residentId, me.id),
      orderBy: [desc(clientHealthContact.createdAt)],
    }),
    db.query.clientLegalContact.findMany({
      where: eq(clientLegalContact.residentId, me.id),
      orderBy: [desc(clientLegalContact.createdAt)],
    }),
    db.query.clientPermit.findFirst({
      where: eq(clientPermit.residentId, me.id),
    }),
    // S4: what a client may pick instead of typing. Public fields only.
    db.query.directoryEntry.findMany({
      where: and(
        eq(directoryEntry.active, true),
        inArray(directoryEntry.kind, [
          ...HEALTH_CONTACT_KINDS,
          ...INSURANCE_KINDS,
          ...LEGAL_CONTACT_KINDS,
        ]),
      ),
      columns: { id: true, kind: true, name: true, phone: true, address: true, town: true },
      orderBy: [asc(directoryEntry.name)],
    }),
  ])
  const toOption = (row: (typeof directoryRows)[number]) => ({
    id: row.id,
    name: row.name,
    kindLabel: directoryKindLabel(t, row.kind),
    phone: row.phone,
    address: [row.address, row.town].filter(Boolean).join(', ') || null,
  })
  const healthOptions = directoryRows
    .filter((row) => (HEALTH_CONTACT_KINDS as readonly string[]).includes(row.kind))
    .map(toOption)
  const legalOptions = directoryRows
    .filter((row) => (LEGAL_CONTACT_KINDS as readonly string[]).includes(row.kind))
    .map(toOption)
  const insurerOptions = directoryRows
    .filter((row) => (INSURANCE_KINDS as readonly string[]).includes(row.kind))
    .map(toOption)

  return (
    <div className="space-y-6">
      <ClientFactsBoard
        locale={locale}
        labels={{
          title: t('documents.title'),
          intro: t('documents.intro'),
          privacy: t('documents.privacy'),
          statusPending: t('documents.statusPending'),
          statusConfirmed: t('documents.statusConfirmed'),
          statusRejected: t('documents.statusRejected'),
          confirmMeaning: t('documents.confirmMeaning'),
          staffNote: t('documents.staffNote'),
          add: t('documents.add'),
          edit: t('documents.edit'),
          remove: t('documents.delete'),
          save: t('documents.save'),
          cancel: t('documents.cancel'),
          saved: t('documents.saved'),
          insurance: t('documents.insurance'),
          insuranceEmpty: t('documents.insuranceEmpty'),
          insurerName: t('documents.insurerName'),
          policyNumber: t('documents.policyNumber'),
          validUntil: t('documents.validUntil'),
          validUntilHint: t('documents.validUntilHint'),
          healthContacts: t('documents.healthContacts'),
          healthContactsEmpty: t('documents.healthContactsEmpty'),
          healthContactsHint: t('documents.healthContactsHint'),
          contactName: t('documents.contactName'),
          contactProfession: t('documents.contactProfession'),
          contactProfessionHint: t('documents.contactProfessionHint'),
          contactPhone: t('documents.contactPhone'),
          contactAddress: t('documents.contactAddress'),
          contactNote: t('documents.contactNote'),
          legalContacts: t('documents.legalContacts'),
          legalContactsEmpty: t('documents.legalContactsEmpty'),
          legalContactsHint: t('documents.legalContactsHint'),
          legalRole: t('documents.legalRole'),
          legalRoleHint: t('documents.legalRoleHint'),
          legalOrganisation: t('documents.legalOrganisation'),
          contactEmail: t('documents.contactEmail'),
          legalNoteHint: t('documents.legalNoteHint'),
          permit: t('documents.permit'),
          permitHint: t('documents.permitHint'),
          permitEmpty: t('documents.permitEmpty'),
          permitType: t('documents.permitType'),
          renewalDue: t('documents.renewalDue'),
          renewalExpired: t('documents.renewalExpired'),
          renewalNone: t('documents.renewalNone'),
          permitTypes: {
            N: t('documents.permitN'),
            F: t('documents.permitF'),
            B: t('documents.permitB'),
            C: t('documents.permitC'),
            S: t('documents.permitS'),
            OTHER: t('documents.permitOther'),
            UNSPECIFIED: t('documents.permitUnspecified'),
          },
          directoryPick: t('directory.pickLabel'),
          directoryNone: t('directory.pickNone'),
          directoryHint: t('directory.pickHint'),
        }}
        healthOptions={healthOptions}
        insurerOptions={insurerOptions}
        legalOptions={legalOptions}
        legalContacts={legalContacts.map((row) => ({
          id: row.id,
          name: row.name,
          organisation: row.organisation,
          role: row.role,
          phone: row.phone,
          email: row.email,
          note: row.note,
          status: row.status,
          staffNote: row.staffNote,
        }))}
        insurances={insurances.map((row) => ({
          id: row.id,
          insurerName: row.insurerName,
          policyNumber: row.policyNumber,
          validUntil: row.validUntil ? row.validUntil.toISOString() : null,
          status: row.status,
          staffNote: row.staffNote,
        }))}
        contacts={contacts.map((row) => ({
          id: row.id,
          name: row.name,
          profession: row.profession,
          phone: row.phone,
          address: row.address,
          note: row.note,
          status: row.status,
          staffNote: row.staffNote,
        }))}
        permit={
          permit
            ? {
                id: permit.id,
                type: permit.type,
                validUntil: permit.validUntil ? permit.validUntil.toISOString() : null,
                status: permit.status,
                staffNote: permit.staffNote,
              }
            : null
        }
      />
      <PortalWhoHelps area="health" t={t} />
    </div>
  )
}
