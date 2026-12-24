import { BRAND } from '@/lib/config/brand'
import { PageHeader } from '@/components/ui/Page'
import type { Metadata } from 'next'
import Link from 'next/link'
import { ResidentFormFields } from '@/components/forms'
import { SubmitButton } from '@/components/ui'
import { AnswerForm } from '@/components/ui/AnswerForm'
import { createResident } from '@/lib/actions'
import { RESIDENT_NEW_LABELS } from '@/lib/constants'
import { requirePermission } from '@/lib/auth'
import { and, asc, ne } from 'drizzle-orm'
import { db, resident } from '@/lib/db'
import { residentWorldFilter } from '@/lib/simulation/world'
import { RESIDENT_NAME_SELECT, residentName } from '@/lib/utils/resident-name'
import { RESIDENT_LINK_KINDS } from '@/lib/config/resident-links'
import { RESIDENT_LINK_LABELS as LINK } from '@/lib/constants/labels/housing-ops'

export const metadata: Metadata = { title: `Neue*r ${BRAND.clientTerm}` }

export const dynamic = 'force-dynamic'

export default async function NewResidentPage() {
  const user = await requirePermission('residents:write')
  // «Zieht zusammen mit»: anybody already recorded in the viewer's world.
  const people = await db.query.resident.findMany({
    where: and(ne(resident.status, 'EXITED'), residentWorldFilter(user)),
    columns: RESIDENT_NAME_SELECT,
    orderBy: [asc(resident.displayName), asc(resident.code)],
  })

  return (
    <div>
      <div className="mb-6">
        <PageHeader
          backHref="/residents"
          backLabel={RESIDENT_NEW_LABELS.backLink}
          title={RESIDENT_NEW_LABELS.title}
          description={RESIDENT_NEW_LABELS.step1Subtitle}
        />
      </div>

      <AnswerForm action={createResident} className="space-y-3">
        <ResidentFormFields />

        {people.length > 0 && (
          <fieldset className="card grid grid-cols-1 gap-4 sm:grid-cols-2">
            <legend className="font-semibold text-ui-text">{LINK.intakeLabel}</legend>
            <p className="text-sm text-ui-muted sm:col-span-2">{LINK.intakeHint}</p>
            <div>
              <label htmlFor="moves-with" className="label">
                {LINK.person}
              </label>
              <select id="moves-with" name="movesWithResidentId" className="input" defaultValue="">
                <option value="">{LINK.intakeNone}</option>
                {people.map((person) => (
                  <option key={person.id} value={person.id}>
                    {residentName(person)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="moves-with-kind" className="label">
                {LINK.kind}
              </label>
              <select
                id="moves-with-kind"
                name="movesWithKind"
                className="input"
                defaultValue="PARTNER"
              >
                {RESIDENT_LINK_KINDS.map((kind) => (
                  <option key={kind} value={kind}>
                    {LINK.kinds[kind]}
                  </option>
                ))}
              </select>
            </div>
          </fieldset>
        )}

        {/* Actions */}
        <div className="save-bar flex flex-wrap items-center gap-3">
          <SubmitButton className="btn-primary">{RESIDENT_NEW_LABELS.submit}</SubmitButton>
          <Link href="/residents" className="btn-ghost">
            {RESIDENT_NEW_LABELS.cancel}
          </Link>
        </div>
      </AnswerForm>
    </div>
  )
}
