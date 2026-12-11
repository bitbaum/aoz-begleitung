import { redirect } from 'next/navigation'
import { agendaHref } from '@/lib/config/agenda'

export const dynamic = 'force-dynamic'

/** Old address. Activities now live in the agenda, «In Zürich», filters kept. */
export default async function PortalActivitiesRedirect({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  redirect(agendaHref('city', await searchParams))
}
