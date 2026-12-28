import { claimApplication } from '@/lib/actions/opportunities'
import { OPPORTUNITIES_ADMIN_LABELS as L } from '@/lib/constants/labels/opportunities'

/** Taking a request up without moving it: "I am answering this person." */
export function ClaimRequest({ applicationId }: { applicationId: string }) {
  return (
    <form action={claimApplication} className="mt-3">
      <input type="hidden" name="applicationId" value={applicationId} />
      <button type="submit" className="btn-primary min-h-[44px]">
        {L.reviewClaim}
      </button>
    </form>
  )
}
