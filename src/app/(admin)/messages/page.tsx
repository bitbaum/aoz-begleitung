import type { Metadata } from 'next'
import Link from 'next/link'
import { PageHeader, EmptyState, ListShell } from '@/components/ui/Page'
import { requirePermission } from '@/lib/auth'
import { deskHref, isDirectDesk, readableDesks } from '@/lib/config/message-desks'
import { CARE_ROLE_LABELS } from '@/lib/config/care'
import { staffInbox } from '@/lib/messaging/queries'
import { residentName } from '@/lib/utils/resident-name'
import { formatDateTime } from '@/lib/utils/formatting'
import { MESSAGES_LABELS } from '@/lib/constants/labels'

export const metadata: Metadata = { title: MESSAGES_LABELS.inboxTitle }

export const dynamic = 'force-dynamic'

/**
 * Every resident conversation, the ones waiting longest first.
 *
 * Sorted by how long somebody has been waiting rather than by recent activity:
 * a question from four days ago matters more than one from an hour ago, and
 * "newest first" buries precisely the person nobody has got back to.
 */
export default async function StaffMessagesPage() {
  // The permission opens the page; which conversations are in it is decided by
  // `readableThreadWhere`: the household one for Betreuung and Sozialarbeit,
  // their own clients' for a specialist.
  const staff = await requirePermission('messages:desk')

  const threads = await staffInbox(staff)
  const severalDesks = readableDesks(staff).length > 1
  const waiting = threads.filter((thread) => thread.waitingCount > 0)

  return (
    <div className="space-y-6">
      <PageHeader
        title={MESSAGES_LABELS.inboxTitle}
        description={
          waiting.length > 0
            ? `${waiting.length} ${MESSAGES_LABELS.waitingSuffix}`
            : MESSAGES_LABELS.allAnswered
        }
      />

      {threads.length === 0 ? (
        <EmptyState title={MESSAGES_LABELS.empty} />
      ) : (
        <ListShell>
          <div data-guide="messages" className="divide-y divide-ui-border">
            {threads.map((thread) => (
              <Link
                key={thread.id}
                href={deskHref(thread.resident.id, thread.desk)}
                className="flex items-start justify-between gap-4 p-4 hover:bg-ui-subtle transition-colors min-h-[44px]"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-ui-text">
                      {residentName(thread.resident)}
                    </span>
                    {severalDesks && isDirectDesk(thread.desk) && (
                      <span className="chip-neutral">{CARE_ROLE_LABELS[thread.desk]}</span>
                    )}
                    {thread.waitingCount > 0 && (
                      <span className="chip-warning">{thread.waitingCount}</span>
                    )}
                  </div>
                  <p className="text-sm text-ui-muted mt-1 line-clamp-1">
                    {thread.lastMessagePreview}
                  </p>
                </div>

                <span className="numeric text-sm text-ui-muted shrink-0">
                  {formatDateTime(thread.waitingSince ?? thread.lastMessageAt)}
                </span>
              </Link>
            ))}
          </div>
        </ListShell>
      )}
    </div>
  )
}
