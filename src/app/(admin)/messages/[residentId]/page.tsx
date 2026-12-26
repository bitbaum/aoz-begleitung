import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { TeamChat } from '@/components/messaging/TeamChat'
import { AnswerForm } from '@/components/ui/AnswerForm'
import { settleMessageThread } from '@/lib/actions/messages'
import { defaultDesk, parseMessageDesk } from '@/lib/config/message-desks'
import { requirePermission } from '@/lib/auth'
import { MESSAGES_LABELS } from '@/lib/constants/labels'
import { findMessageResident, openAsTeam } from '@/lib/messaging/queries'
import { residentName } from '@/lib/utils/resident-name'

export const metadata: Metadata = { title: MESSAGES_LABELS.threadTitle }

export const dynamic = 'force-dynamic'

export default async function StaffThreadPage({
  params,
  searchParams,
}: {
  params: Promise<{ residentId: string }>
  searchParams: Promise<{ desk?: string | string[] }>
}) {
  const { residentId } = await params
  // The inbox is gated; the thread it links to must be too, or the
  // boundary is a link you can simply not click.
  const staff = await requirePermission('messages:desk')

  const { desk: asked } = await searchParams
  const desk = asked === undefined ? defaultDesk(staff) : parseMessageDesk(asked)
  const resident = desk && (await findMessageResident(residentId, desk, staff))
  if (!desk || !resident) notFound()

  const { conversation, waiting } = await openAsTeam(resident, desk, staff)

  return (
    <>
      <h1 className="sr-only">
        {MESSAGES_LABELS.threadTitle}: {residentName(resident)}
      </h1>
      <TeamChat
        residentId={residentId}
        desk={desk}
        conversation={conversation}
        notice={
          <div className="flex flex-wrap items-center justify-center gap-x-3">
            <span>{MESSAGES_LABELS.readBy[desk]}</span>
            {waiting > 0 && (
              <AnswerForm action={settleMessageThread}>
                <input type="hidden" name="residentId" value={residentId} />
                <input type="hidden" name="desk" value={desk} />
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
