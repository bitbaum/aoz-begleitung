import type { Metadata } from 'next'
import { requirePermission } from '@/lib/auth'
import { createOpportunity } from '@/lib/actions'
import { OpportunityFormFields } from '@/components/opportunities/OpportunityFormFields'
import { PageHeader } from '@/components/ui/Page'
import { OPPORTUNITIES_ADMIN_LABELS as L } from '@/lib/constants'
import { directoryEntryOptions } from '@/lib/data/opportunities'
import { viewerWorld } from '@/lib/simulation/world'
import { notFound } from 'next/navigation'

export const metadata: Metadata = { title: L.createTitle }
export const dynamic = 'force-dynamic'

export default async function NewOpportunityPage() {
  const staff = await requirePermission('opportunities:write')
  // Listings are shared REAL reference data: a /demo persona never creates one.
  if (viewerWorld(staff)) notFound()
  const directoryEntries = await directoryEntryOptions()

  return (
    <div className="max-w-3xl">
      <div className="mb-6">
        <PageHeader
          title={L.createTitle}
          description={L.createDescription}
          backHref="/opportunities"
          backLabel={L.detailBack}
        />
      </div>

      {/* The form element lives inside the component, so a rejected save
          returns into it instead of unmounting the route and discarding every
          field. @see lib/actions/opportunities OpportunityFormState */}
      <OpportunityFormFields
        action={createOpportunity}
        cancelHref="/opportunities"
        directoryEntries={directoryEntries}
      />
    </div>
  )
}
