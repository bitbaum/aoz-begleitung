import type { Metadata } from 'next'
import { and, desc, eq, gte, inArray, isNotNull, isNull, or } from 'drizzle-orm'
import { redirect } from 'next/navigation'
import { PageHeader } from '@/components/ui/Page'
import { PairPanel } from '@/components/tandem/PairPanel'
import { TandemRequestForm } from '@/components/tandem/TandemForms'
import { TandemThread } from '@/components/tandem/TandemThread'
import { answerTandemForm, withdrawTandemRequestForm } from '@/lib/actions/tandem'
import { loadCareerProfile } from '@/lib/career/data'
import { knownLanguages } from '@/lib/client-facts/languages'
import {
  COMMUNITY_LANGUAGES,
  COMMUNITY_LANGUAGE_ENDONYMS,
  isCommunityLanguage,
} from '@/lib/config/directory'
import { TANDEM_AVAILABILITY, TANDEM_ENDED_VISIBLE_DAYS, TANDEM_OFFERS } from '@/lib/config/tandem'
import { db, resident, tandem, tandemPlan, tandemRequest } from '@/lib/db'
import { getRequestTranslator } from '@/lib/i18n/request'
import type { Translator } from '@/lib/i18n'
import { tandemOfferLabel, tandemSlotLabel } from '@/lib/i18n/community-labels'
import { commonGround } from '@/lib/tandem/pairing'
import { requireResidentCookie } from '@/lib/portal-auth'
import { formatDate } from '@/lib/utils/formatting'
import { LOCALES } from '@/lib/i18n/locales'
import { unreadCountFor, type MessageParty } from '@/lib/messaging/thread'
import {
  clientViewer,
  loadTandemMessages,
  markTandemThreadRead,
  openThread,
} from '@/lib/tandem/messages'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getRequestTranslator()
  return { title: t('tandem.title') }
}

function languageNames(codes: readonly string[]): string {
  return codes.map((c) => (isCommunityLanguage(c) ? COMMUNITY_LANGUAGE_ENDONYMS[c] : c)).join(' · ')
}

/**
 * Tandem (B15), the client's side: ask for one, say yes or no to a proposal,
 * log a meeting, end it any time without a reason. A volunteer is shown only
 * by first name and what they offer — and sees only what is written here.
 */
export default async function PortalTandemPage() {
  const code = await requireResidentCookie('/login')
  const { t, locale } = await getRequestTranslator()
  const me = await db.query.resident.findFirst({
    where: eq(resident.code, code),
    columns: { id: true, displayName: true, languages: true },
  })
  if (!me) redirect('/portal')
  const intl = LOCALES[locale].intlTag

  const now = new Date()
  const endedSince = new Date(now.getTime() - TANDEM_ENDED_VISIBLE_DAYS * 86_400_000)

  const [lastRequest, tandems, { profile: career }] = await Promise.all([
    db.query.tandemRequest.findFirst({
      where: eq(tandemRequest.residentId, me.id),
      orderBy: [desc(tandemRequest.createdAt)],
    }),
    db.query.tandem.findMany({
      where: and(
        eq(tandem.residentId, me.id),
        or(
          inArray(tandem.status, ['PROPOSED', 'ACTIVE']),
          // One that ran and is over stays a while: it must not just vanish.
          and(isNotNull(tandem.startsOn), gte(tandem.endedAt, endedSince)),
        ),
      ),
      orderBy: [desc(tandem.createdAt)],
      with: {
        volunteer: {
          columns: { firstName: true, offers: true, languages: true, availability: true },
        },
        request: { columns: { wants: true, languages: true, availability: true } },
        meetings: { orderBy: (m, { desc: d }) => [d(m.metOn)] },
        plans: { where: isNull(tandemPlan.closedAt) },
        checkIns: true,
      },
    }),
    loadCareerProfile(me.id),
  ])
  const openRequest = lastRequest?.status === 'OPEN' ? lastRequest : null
  const active = tandems.filter((row) => row.status === 'ACTIVE')
  const proposed = tandems.filter((row) => row.status === 'PROPOSED')
  const ended = active.length > 0 ? [] : tandems.filter((row) => row.status === 'ENDED')

  // The pair thread of each ACTIVE tandem. `openThread` re-checks membership,
  // status and world; opening the page is reading it, so the other member's
  // messages are marked read after the "new" count is taken.
  const self: MessageParty = { kind: 'resident', residentId: me.id }
  const viewer = await clientViewer(me.id)
  const threads = new Map(
    await Promise.all(
      active.map(async (row) => {
        const opened = viewer ? await openThread(row.id, viewer) : null
        if (!opened) return [row.id, null] as const
        const messages = await loadTandemMessages(row.id)
        const unread = unreadCountFor(messages, self)
        if (unread > 0) await markTandemThreadRead(row.id, self)
        return [row.id, { subject: opened.subject, messages, unread }] as const
      }),
    ),
  )
  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <PageHeader
        title={t('tandem.title')}
        description={t('tandem.subtitle')}
        backHref="/portal"
        backLabel={t('action.back')}
      />

      {active.map((row) => (
        <PairPanel
          key={row.id}
          t={t}
          intl={intl}
          side="CLIENT"
          partnerName={row.volunteer.firstName}
          shared={commonGround(row.request, row.volunteer).offers}
          tandem={row}
          now={now}
          messages={
            threads.get(row.id) ? (
              <TandemThreadSection t={t} intl={intl} self={self} thread={threads.get(row.id)!} />
            ) : null
          }
        />
      ))}

      {ended.map((row) => (
        <section key={row.id} className="card space-y-1">
          <h2 className="font-semibold text-ui-text">
            {t('tandem.endedTitle')}: {row.volunteer.firstName}
          </h2>
          <p className="text-sm text-ui-muted">{t('tandem.endedBody')}</p>
        </section>
      ))}

      {proposed.map((row) => (
        <section key={row.id} className="card space-y-3">
          <h2 className="font-semibold text-ui-text">
            {t('tandem.proposalFrom')} {row.volunteer.firstName}
          </h2>
          <CommonGround t={t} common={commonGround(row.request, row.volunteer)} />
          <VolunteerFacts t={t} volunteer={row.volunteer} />
          {row.clientAgreedAt ? (
            <p className="text-sm text-ui-muted">{t('tandem.waitingForOther')}</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              <form action={answerTandemForm}>
                <input type="hidden" name="side" value="CLIENT" />
                <input type="hidden" name="tandemId" value={row.id} />
                <input type="hidden" name="answer" value="yes" />
                <button type="submit" className="btn-primary min-h-[44px]">
                  {t('tandem.yes')}
                </button>
              </form>
              <form action={answerTandemForm}>
                <input type="hidden" name="side" value="CLIENT" />
                <input type="hidden" name="tandemId" value={row.id} />
                <input type="hidden" name="answer" value="no" />
                <button type="submit" className="btn-outline min-h-[44px]">
                  {t('tandem.no')}
                </button>
              </form>
            </div>
          )}
          <p className="text-xs text-ui-muted">{t('tandem.consentHint')}</p>
        </section>
      ))}

      {openRequest ? (
        <section className="card space-y-2">
          <h2 className="font-semibold text-ui-text">{t('tandem.requestOpen')}</h2>
          <p className="text-sm text-ui-muted">
            {openRequest.wants.map((id) => tandemOfferLabel(t, id)).join(' · ')}
          </p>
          <p className="text-sm text-ui-muted">{languageNames(openRequest.languages)}</p>
          {proposed.length === 0 ? (
            <p className="text-sm text-ui-text">{t('tandem.requestNext')}</p>
          ) : null}
          <form action={withdrawTandemRequestForm}>
            <input type="hidden" name="requestId" value={openRequest.id} />
            <button type="submit" className="btn-ghost min-h-[44px]">
              {t('tandem.withdraw')}
            </button>
          </form>
        </section>
      ) : active.length === 0 ? (
        <section className="card space-y-3">
          <h2 className="font-semibold text-ui-text">{t('tandem.askTitle')}</h2>
          <p className="text-sm text-ui-muted">{t('tandem.askIntro')}</p>
          <TandemRequestForm
            // What they wrote last time is still true: ask once.
            defaults={{
              shownName:
                lastRequest?.shownName ?? (me.displayName ?? '').trim().split(/\s+/)[0] ?? '',
              wants: lastRequest?.wants ?? [],
              languages: lastRequest?.languages ?? knownLanguages(me.languages, career.languages),
              availability: lastRequest?.availability ?? [],
              area: lastRequest?.area ?? '',
            }}
            offers={TANDEM_OFFERS.map((value) => ({ value, label: tandemOfferLabel(t, value) }))}
            slots={TANDEM_AVAILABILITY.map((value) => ({
              value,
              label: tandemSlotLabel(t, value),
            }))}
            languages={COMMUNITY_LANGUAGES.map((value) => ({
              value,
              label: COMMUNITY_LANGUAGE_ENDONYMS[value],
            }))}
            labels={{
              shownName: t('tandem.shownName'),
              shownNameHint: t('tandem.shownNameHint'),
              wants: t('tandem.wants'),
              languages: t('tandem.languages'),
              availability: t('tandem.availability'),
              area: t('tandem.area'),
              note: t('tandem.note'),
              noteHint: t('tandem.noteHint'),
              submit: t('tandem.askSubmit'),
              sent: t('tandem.askSent'),
              errors: {
                INVALID: t('tandem.errorInvalid'),
                ALREADY_OPEN: t('tandem.errorAlreadyOpen'),
                SIGNED_OUT: t('tandem.errorInvalid'),
              },
            }}
          />
        </section>
      ) : null}
    </div>
  )
}

function TandemThreadSection({
  t,
  intl,
  self,
  thread,
}: {
  t: Translator
  intl: string
  self: MessageParty
  thread: {
    subject: { id: string; clientName: string; volunteerName: string }
    messages: Awaited<ReturnType<typeof loadTandemMessages>>
    unread: number
  }
}) {
  return (
    <div className="space-y-2 border-t border-ui-border pt-3">
      <h3 className="font-semibold text-ui-text flex items-center gap-2">
        {t('tandem.threadTitle')}
        {thread.unread > 0 ? (
          <span className="chip-neutral numeric">
            {thread.unread} {t('messages.unread')}
          </span>
        ) : null}
      </h3>
      <p className="text-xs text-ui-muted">{t('tandem.threadHint')}</p>
      <TandemThread
        tandemId={thread.subject.id}
        initialMessages={thread.messages}
        self={self}
        side="CLIENT"
        names={{ client: thread.subject.clientName, volunteer: thread.subject.volunteerName }}
        intlTag={intl}
        labels={{
          empty: t('tandem.threadEmpty'),
          placeholder: t('messages.placeholder'),
          send: t('messages.send'),
          sendFailed: t('messages.sendFailed'),
          you: t('messages.you'),
        }}
      />
    </div>
  )
}

function CommonGround({ t, common }: { t: Translator; common: ReturnType<typeof commonGround> }) {
  return (
    <p className="text-sm text-ui-text">
      <span className="font-medium">{t('tandem.matches')}</span>{' '}
      {[
        ...common.offers.map((id) => tandemOfferLabel(t, id)),
        ...common.languages.map((code) => languageNames([code])),
        ...common.slots.map((id) => tandemSlotLabel(t, id)),
      ].join(' · ')}
    </p>
  )
}

function VolunteerFacts({
  t,
  volunteer,
}: {
  t: Translator
  volunteer: { offers: string[]; languages: string[]; availability: string[] }
}) {
  return (
    <dl className="grid gap-1 text-sm">
      <div>
        <dt className="inline text-ui-muted">{t('tandem.offers')}</dt>{' '}
        <dd className="inline">
          {volunteer.offers.map((id) => tandemOfferLabel(t, id)).join(' · ')}
        </dd>
      </div>
      <div>
        <dt className="inline text-ui-muted">{t('tandem.languages')}</dt>{' '}
        <dd className="inline">{languageNames(volunteer.languages)}</dd>
      </div>
      <div>
        <dt className="inline text-ui-muted">{t('tandem.availability')}</dt>{' '}
        <dd className="inline">
          {volunteer.availability.map((id) => tandemSlotLabel(t, id)).join(' · ')}
        </dd>
      </div>
    </dl>
  )
}
