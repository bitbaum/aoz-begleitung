import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { eq } from 'drizzle-orm'
import { getPortalResident } from '@/lib/portal-auth'
import { PageHeader } from '@/components/ui/Page'
import { TextBox } from '@/components/ui/TextBox'
import { getRequestTranslator } from '@/lib/i18n/request'
import { trialContinueLabel, trialMatchLabel } from '@/lib/i18n/opportunity-labels'
import { submitClientCheckIn } from '@/lib/actions/board'
import { clientCheckInsAnswered } from '@/lib/data/board'
import { db, opportunityApplication } from '@/lib/db'
import {
  TRIAL_CONTINUE_ANSWERS,
  TRIAL_MATCH_ANSWERS,
  trialCheckInDue,
} from '@/lib/opportunities/trial'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getRequestTranslator()
  return { title: t('board.checkInTitle') }
}
export const dynamic = 'force-dynamic'

type Props = {
  params: Promise<{ applicationId: string }>
  searchParams: Promise<{ error?: string }>
}

/**
 * The trial check-in (B7): three questions about the LISTING, after the
 * first day or two. Never a rating of the person.
 */
export default async function TrialCheckInPage({ params, searchParams }: Props) {
  const resident = await getPortalResident()
  if (!resident) redirect('/login')
  const { t } = await getRequestTranslator()
  const { applicationId } = await params
  const { error } = await searchParams

  const application = await db.query.opportunityApplication.findFirst({
    where: eq(opportunityApplication.id, applicationId),
    columns: { id: true, residentId: true, stage: true, stageChangedAt: true },
    with: { opportunity: { columns: { title: true } } },
  })
  // Not yours looks exactly like not there.
  if (!application || application.residentId !== resident.id) notFound()
  const answered = await clientCheckInsAnswered([application.id])
  if (!trialCheckInDue(application, answered.has(application.id))) {
    redirect('/portal/opportunities')
  }
  const title = (application.opportunity as unknown as { title: string }).title

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('board.checkInTitle')}
        description={title}
        backHref="/portal/opportunities"
        backLabel={t('board.back')}
      />
      <p className="text-sm text-ui-muted">{t('board.checkInLead')}</p>
      {error ? (
        <p className="alert-error" role="alert">
          {t('board.errorIncomplete')}
        </p>
      ) : null}

      <form action={submitClientCheckIn} className="card space-y-5">
        <input type="hidden" name="applicationId" value={application.id} />
        <fieldset>
          <legend className="text-sm font-medium text-ui-text">{t('board.checkInMatch')}</legend>
          <div className="mt-2 flex flex-wrap gap-3">
            {TRIAL_MATCH_ANSWERS.map((answer) => (
              <label key={answer} className="inline-flex min-h-[44px] items-center gap-2 text-sm">
                <input type="radio" name="matchesDescription" value={answer} required />
                {trialMatchLabel(t, answer)}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="text-sm font-medium text-ui-text">{t('board.checkInContinue')}</legend>
          <div className="mt-2 flex flex-wrap gap-3">
            {TRIAL_CONTINUE_ANSWERS.map((answer) => (
              <label key={answer} className="inline-flex min-h-[44px] items-center gap-2 text-sm">
                <input type="radio" name="wantsToContinue" value={answer} required />
                {trialContinueLabel(t, answer)}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="inline-flex min-h-[44px] items-center gap-2 text-sm">
          <input type="checkbox" name="listingWrong" />
          {t('board.checkInWrong')}
        </label>
        <TextBox label={t('board.checkInNote')} name="note" maxLength={1000} rows={3} />
        <button type="submit" className="btn-primary">
          {t('board.checkInSubmit')}
        </button>
      </form>
    </div>
  )
}
