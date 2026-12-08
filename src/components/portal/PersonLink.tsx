import Link from 'next/link'
import { residentName, type NamedResident } from '@/lib/utils/resident-name'

/**
 * A flatmate's name, always as a link to their profile: one's own name goes to
 * one's own profile, anyone else's to the flatmate view. Every name on the
 * chore screens goes through here, so none is ever a dead end.
 */
export function PersonLink({
  person,
  viewerId,
  className = 'font-medium text-brand-primary hover:underline',
}: {
  person: NamedResident & { id: string }
  viewerId: string
  className?: string
}) {
  const href = person.id === viewerId ? '/portal/profile' : `/portal/roommates/${person.id}`
  return (
    <Link href={href} className={className}>
      {residentName(person)}
    </Link>
  )
}
