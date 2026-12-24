import type { Metadata } from 'next'
import { and, eq, isNull } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import { PresentationView } from '@/components/presentation/PresentationView'
import { getCurrentUser } from '@/lib/auth'
import { hasPermission } from '@/lib/auth/role-policy'
import { presentationOf, presentationsFor } from '@/lib/config/presentations'
import { db, presentationLink } from '@/lib/db'
import { OFFICE_BASE } from '@/lib/office/office'
import { isSeller } from '@/lib/office/seller'

export const dynamic = 'force-dynamic'
// The link is the credential: never indexed, never sent on as a referrer.
export const metadata: Metadata = {
  title: 'Präsentation',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
}

/**
 * `/praesentation/<link>` for the person it was given to, and
 * `/praesentation/leitung` for whoever may open the back office. A blocked or
 * unknown link answers 404 like any address that does not exist.
 */
export default async function PresentationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params

  const own = presentationOf(id)
  if (own) {
    const viewer = await getCurrentUser()
    if (!viewer || !hasPermission(viewer, 'office:read')) notFound()
    if (!presentationsFor(await isSeller(viewer)).includes(own)) notFound()
    return <PresentationView presentation={own} backHref={`${OFFICE_BASE}/presentations`} />
  }

  const link = await db.query.presentationLink.findFirst({
    where: and(eq(presentationLink.id, id), isNull(presentationLink.revokedAt)),
    columns: { id: true, presentation: true, recipient: true },
  })
  const presentation = link ? presentationOf(link.presentation) : null
  if (!link || !presentation) notFound()
  return (
    <PresentationView presentation={presentation} linkId={link.id} recipient={link.recipient} />
  )
}
