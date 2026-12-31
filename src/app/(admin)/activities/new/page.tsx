import type { Metadata } from 'next'
import Link from '@/components/ui/Link'
import { createActivity } from '@/lib/actions'
import { requirePermission } from '@/lib/auth'
import { ActivityFormFields } from '@/components/activities/ActivityFormFields'
import { PageHeader } from '@/components/ui/Page'
import { ACTIVITIES_ADMIN_LABELS } from '@/lib/constants'

export const metadata: Metadata = { title: ACTIVITIES_ADMIN_LABELS.createTitle }

export const dynamic = 'force-dynamic'

export default async function NewActivityPage() {
  // The form posted to an action that only checked "are you staff at all".
  // Curating the public catalogue is a write, so the page asks for the write.
  await requirePermission('activities:write')
  return (
    <div className="max-w-3xl">
      <div className="mb-6">
        <PageHeader
          title={ACTIVITIES_ADMIN_LABELS.createTitle}
          description={ACTIVITIES_ADMIN_LABELS.createDescription}
          backHref="/activities"
          backLabel={ACTIVITIES_ADMIN_LABELS.backLabel}
        />
      </div>

      <form action={createActivity} className="space-y-4">
        <ActivityFormFields />
        <div className="save-bar">
          <button type="submit" className="btn btn-primary">
            {ACTIVITIES_ADMIN_LABELS.save}
          </button>
          <Link href="/activities" className="btn btn-outline">
            {ACTIVITIES_ADMIN_LABELS.cancel}
          </Link>
        </div>
      </form>
    </div>
  )
}
