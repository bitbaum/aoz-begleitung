import type { Metadata } from 'next'
import { and, desc, eq, inArray } from 'drizzle-orm'
import { redirect } from 'next/navigation'
import { PageHeader } from '@/components/ui/Page'
import { MeetingLogForm, TandemRequestForm } from '@/components/tandem/TandemForms'
import { TandemThread } from '@/components/tandem/TandemThread'
import { answerTandemForm, endOwnTandemForm, withdrawTandemRequestForm } from '@/lib/actions/tandem'
import { loadCareerProfile } from '@/lib/career/data'
import { knownLanguages } from '@/lib/client-facts/languages'
import {
  COMMUNITY_LANGUAGES,
  COMMUNITY_LANGUAGE_ENDONYMS,
  isCommunityLanguage,
} from '@/lib/config/directory'
import { TANDEM_AVAILABILITY, TANDEM_OFFERS } from '@/lib/config/tandem'
import { db, resident, tandem, tandemRequest } from '@/lib/db'
import { getRequestTranslator } from '@/lib/i18n/request'
import type { Translator } from '@/lib/i18n'
import { tandemOfferLabel, tandemSlotLabel } from '@/lib/i18n/community-labels'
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

  const [openRequest, tandems, { profile: career }] = await Promise.all([
    db.query.tandemRequest.findFirst({
      where: and(eq(tandemRequest.residentId, me.id), eq(tandemRequest.status, 'OPEN')),
    }),
    db.query.tandem.findMany({
      where: and(eq(tandem.residentId, me.id), inArray(tandem.status, ['PROPOSED', 'ACTIVE'])),
      orderBy: [desc(tandem.createdAt)],
      with: {
        volunteer: {
          columns: { firstName: true, offers: true, languages: true, availability: true },
        },
        meetings: { orderBy: (m, { desc: d }) => [d(m.metOn)] },
      },
    }),
    loadCareerProfile(me.id),
  ])
  const active = tandems.filter((row) => row.status === 'ACTIVE')
  const proposed = tandems.filter((row) => row.status === 'PROPOSED')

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
  const meetingErrors = {
    EMPTY: t('tandem.errorNoteEmpty'),
    TOO_LONG: t('tandem.errorNoteLong'),
    INVALID: t('tandem.errorInvalid'),
    NOT_ACTIVE: t('tandem.errorInvalid'),
    NOT_YOURS: t('tandem.errorInvalid'),
    SIGNED_OUT: t('tandem.errorInvalid'),
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <PageHeader
        title={t('tandem.title')}
        description={t('tandem.subtitle')}
        backHref="/portal"
        backLabel={t('action.back')}
      />

      {active.map((row) => (
        <section key={row.id} className="card space-y-3">
          <h2 className="font-semibold text-ui-text">
            {t('tandem.activeWith')} {row.volunteer.firstName}
          </h2>
          <p className="text-sm text-ui-muted">
            {row.startsOn ? `${t('tandem.since')} ${formatDate(row.startsOn, intl)}` : null}
            {row.reviewOn ? ` · ${t('tandem.reviewOn')} ${formatDate(row.reviewOn, intl)}` : null}
          </p>
          <p className="text-sm text-ui-muted">{t('tandem.firstMeetingHint')}</p>
          {row.meetings.length > 0 ? (
            <ul className="space-y-1 text-sm">
              {row.meetings.map((meeting) => (
                <li key={meeting.id} className="border-t border-ui-border pt-1">
                  <span className="numeric text-ui-muted">{formatDate(meeting.metOn, intl)}</span>{' '}
                  {meeting.note}
                </li>
              ))}
            </ul>
          ) : null}
          {threads.get(row.id) ? (
            <TandemThreadSection t={t} intl={intl} self={self} thread={threads.get(row.id)!} />
          ) : null}
          <details>
            <summary className="flex min-h-[44px] cursor-pointer items-center text-sm font-medium text-action">
              {t('tandem.logMeeting')}
            </summary>
            <MeetingLogForm
              tandemId={row.id}
              side="CLIENT"
              locale={locale}
              labels={{
                metOn: t('tandem.metOn'),
                note: t('tandem.meetingNote'),
                noteHint: t('tandem.meetingNoteHint'),
                submit: t('tandem.logMeeting'),
                errors: meetingErrors,
              }}
            />
          </details>
          <details>
            <summary className="flex min-h-[44px] cursor-pointer items-center text-sm text-ui-muted">
              {t('tandem.end')}
            </summary>
            <p className="mb-2 text-sm text-ui-muted">{t('tandem.endHint')}</p>
            <form action={endOwnTandemForm}>
              <input type="hidden" name="side" value="CLIENT" />
              <input type="hidden" name="tandemId" value={row.id} />
              <button type="submit" className="btn-outline min-h-[44px] text-status-error-text">
                {t('tandem.end')}
              </button>
            </form>
          </details>
        </section>
      ))}

      {proposed.map((row) => (
        <section key={row.id} className="card space-y-3">
          <h2 className="font-semibold text-ui-text">
            {t('tandem.proposalFrom')} {row.volunteer.firstName}
          </h2>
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
            defaultLanguages={knownLanguages(me.languages, career.languages)}
            defaultName={(me.displayName ?? '').trim().split(/\s+/)[0] ?? ''}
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
