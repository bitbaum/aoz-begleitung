import Link from 'next/link'
import { ResidentAvatar } from '@/components/portal/ResidentAvatar'
import { residentName } from '@/lib/utils/resident-name'
import { personHref } from '@/components/portal/PersonLink'
import type { UnitMember } from '@/lib/portal-auth'

/**
 * The people I live with, each a link to their profile. One list for the
 * apartment page and the housemates page, so a name is a door everywhere.
 * The reader's own row links to their own profile instead.
 */
export function PortalHousemateList({
  members,
  viewerId,
  youLabel,
}: {
  members: readonly UnitMember[]
  viewerId: string
  youLabel: string
}) {
  return (
    <ul className="divide-y divide-ui-border">
      {members.map((member) => {
        const isViewer = member.id === viewerId
        return (
          <li key={member.id}>
            <Link
              href={personHref(member.id, viewerId)}
              className="flex min-h-[52px] items-center gap-3 py-2 hover:bg-ui-subtle"
            >
              <ResidentAvatar resident={member} photoVersion={member.photoVersion} size="sm" />
              <span className="min-w-0 flex-1 truncate font-medium text-ui-text">
                {residentName(member)}
              </span>
              {isViewer ? <span className="chip chip-neutral">{youLabel}</span> : null}
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
