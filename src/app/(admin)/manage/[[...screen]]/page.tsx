import { STAFF_LANGUAGE } from '@/lib/config/staff-language'
import '@/components/office/office.css'
import type { Metadata } from 'next'
import Link from '@/components/ui/Link'
import { notFound } from 'next/navigation'
import type { ReactNode } from 'react'
import { backOfficeLang, mayOpen, screenOf } from '@bitbaum/adminkit'
import { BackOfficeFrame, Health, Inbox, Overview } from '@bitbaum/adminkit/react'
import { Numbers } from '@bitbaum/adminkit/numbers/react'
import { DemoDoor } from '@/components/office/DemoDoor'
import { GrowthScreen } from '@/components/office/GrowthScreen'
import { ImpactScreen } from '@/components/office/ImpactScreen'
import { PresentationsScreen } from '@/components/office/PresentationsScreen'
import { ProductScreen } from '@/components/office/ProductScreen'
import { RecordsScreen } from '@/components/office/RecordsScreen'
import { TeamScreen } from '@/components/office/TeamScreen'
import { replyToQuestion, setQuestionDone } from '@/lib/actions/office'
import { requirePermission, type AuthUser } from '@/lib/auth'
import { hasPermission } from '@/lib/auth/role-policy'
import { BRAND } from '@/lib/config/brand'
import { loadHealth } from '@/lib/office/health'
import { loadInbox } from '@/lib/office/inbox'
import { OFFICE, OFFICE_BASE, OFFICE_LABELS, officeFor } from '@/lib/office/office'
import { loadOverview } from '@/lib/office/overview'
import { isSeller } from '@/lib/office/seller'
import { loadUsage } from '@/lib/office/usage'

export const metadata: Metadata = { title: 'Verwaltung' }
export const dynamic = 'force-dynamic'

type Params = Record<string, string | string[] | undefined>

const KIT = {
  product: OFFICE.product,
  base: OFFICE_BASE,
  // The shared back office speaks German and English; elsewhere it is English.
  lang: backOfficeLang(STAFF_LANGUAGE),
  labels: OFFICE_LABELS,
  Link,
} as const

const NUMBERS_WORDS = {
  people: `${BRAND.clientTermPlural} in Begleitung`,
  nobody: `Noch keine ${BRAND.clientTermPlural} erfasst.`,
  started: 'Haben das Portal benutzt',
  startedWhy: '{n} von {of}, die in den letzten 30 Tagen dazukamen, haben etwas getan.',
  joinedChart: 'Neu pro Woche',
  joinedCaption: 'Nach der Woche, in der die Person erfasst wurde, letzte 13 Wochen.',
  did: 'Wofür das Portal benutzt wird, letzte 30 Tage',
}

/** One function per screen, so a page reads only what it shows. */
const SCREENS: Record<string, (viewer: AuthUser, params: Params) => Promise<ReactNode>> = {
  overview: async (viewer, params) => (
    <>
      <DemoDoor viewer={viewer} />
      <Overview {...KIT} {...await loadOverview(viewer)} all={params.all === '1'} />
    </>
  ),
  inbox: async (viewer, params) => {
    const canAnswer = hasPermission(viewer, 'system:configure')
    return (
      <Inbox
        {...KIT}
        items={await loadInbox(viewer)}
        {...(params.notice === 'sent' || params.notice === 'failed'
          ? { notice: params.notice }
          : {})}
        {...(canAnswer ? { reply: replyToQuestion, setDone: setQuestionDone } : {})}
      />
    )
  },
  people: async (viewer, params) => (
    <div data-guide="team">
      <TeamScreen viewer={viewer} params={params} />
    </div>
  ),
  numbers: async (viewer) => (
    <Numbers {...KIT} report={await loadUsage(viewer)} words={NUMBERS_WORDS} who={false}>
      <p className="mt-6 text-sm text-ui-muted">
        Gezählt wird aus den Einträgen selbst, nur als Summe. Wer das Portal wie oft öffnet, wird
        nicht aufgezeichnet.
      </p>
    </Numbers>
  ),
  impact: async (viewer) => (
    <div data-guide="impact">
      <ImpactScreen viewer={viewer} />
    </div>
  ),
  growth: async (viewer, params) => (
    <GrowthScreen viewer={viewer} notice={params.notice} open={params.open} />
  ),
  presentations: async (viewer, params) => (
    <PresentationsScreen viewer={viewer} made={params.made} />
  ),
  product: async () => <ProductScreen />,
  records: async (viewer, params) => <RecordsScreen viewer={viewer} params={params} />,
  health: async () => <Health {...KIT} {...await loadHealth()} />,
}

/**
 * The back office. `office:read` opens it: a system administrator, and the
 * demo Admin with the simulated world's figures. Every change on it asks for
 * its own permission again (`lib/actions/office.ts`).
 */
export default async function ManagePage({
  params,
  searchParams,
}: {
  params: Promise<{ screen?: string[] }>
  searchParams: Promise<Params>
}) {
  const viewer = await requirePermission('office:read')
  const office = officeFor(await isSeller(viewer))
  const id = screenOf((await params).screen)
  const render = id ? SCREENS[id] : undefined
  if (!id || !render || !mayOpen(office, id, 'admin')) notFound()

  return (
    <BackOfficeFrame {...KIT} office={office} current={id} role="admin">
      {await render(viewer, await searchParams)}
    </BackOfficeFrame>
  )
}
