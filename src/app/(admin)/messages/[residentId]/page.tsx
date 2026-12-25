import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { TeamChat } from '@/components/messaging/TeamChat'
import { AnswerForm } from '@/components/ui/AnswerForm'
import { settleMessageThread } from '@/lib/actions/messages'
import { requirePermission } from '@/lib/auth'
import { MESSAGES_LABELS } from '@/lib/constants/labels'
import { findMessageResident, openAsTeam } from '@/lib/messaging/queries'
import { residentName } from '@/lib/utils/resident-name'

export const metadata: Metadata = { title: MESSAGES_LABELS.threadTitle }

export const dynamic = 'force-dynamic'

export default async function StaffThreadPage({
  params,
}: {
  params: Promise<{ residentId: string }>
}) {
  const { residentId } = await params
  // The inbox is gated; the thread it links to must be too, or the
  // boundary is a link you can simply not click.
  const staff = await requirePermission('messages:read')

  const resident = await findMessageResident(residentId, staff)
  if (!resident) notFound()

  const { conversation, waiting } = await openAsTeam(resident, staff)

  return (
    <>
      <h1 className="sr-only">
        {MESSAGES_LABELS.threadTitle}: {residentName(resident)}
      </h1>
      <TeamChat
        residentId={residentId}
        conversation={conversation}
        notice={
          <div className="flex flex-wrap items-center justify-center gap-x-3">
            <span>{MESSAGES_LABELS.languageHint}</span>
            {waiting > 0 && (
              <AnswerForm action={settleMessageThread}>
                <input type="hidden" name="residentId" value={residentId} />
                <button type="submit" className="btn-ghost">
                  {MESSAGES_LABELS.settle}
                </button>
              </AnswerForm>
            )}
          </div>
        }
      />
    </>
  )
}
