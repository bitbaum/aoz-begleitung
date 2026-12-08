import { redirect } from 'next/navigation'
import { agendaHref } from '@/lib/config/agenda'

export const dynamic = 'force-dynamic'

/** Old address. House events now live in the agenda, «Im Haus». */
export default function PortalEventsRedirect() {
  redirect(agendaHref('house'))
}
