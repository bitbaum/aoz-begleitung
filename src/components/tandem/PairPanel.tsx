import Link from '@/components/ui/Link'
import { MessageSquare } from 'lucide-react'
import { MeetingLogForm } from '@/components/tandem/TandemForms'
import { ActionForm } from '@/components/ui/ActionForm'
import { DateInput } from '@/components/ui/DateInput'
import { SubmitButton } from '@/components/ui/SubmitButton'
import {
  answerTandemMeeting,
  endOwnTandemForm,
  proposeTandemMeeting,
  saveTandemFocus,
  tandemCheckInAnswer,
} from '@/lib/actions/tandem'
import {
  TANDEM_CHECK_IN_ANSWERS,
  TANDEM_FOCUS_MAX,
  TANDEM_PLACE_MAX,
  type TandemCheckInAnswer,
} from '@/lib/config/tandem'
import type { MessageKey, Translator } from '@/lib/i18n'
import { tandemIdea } from '@/lib/i18n/community-labels'
import { planView, type OpenPlan, type TandemSide } from '@/lib/tandem/plan'
import { checkInDue, type CheckIn } from '@/lib/tandem/review'
import { formatDate } from '@/lib/utils/formatting'
import { formatMeetingTime, toDatetimeLocalInput } from '@/lib/utils/local-time'

export interface PairPanelTandem {
  id: string
  startsOn: string | null
  reviewOn: string | null
  focus: string | null
  meetings: { id: string; metOn: string; note: string }[]
  plans: OpenPlan[]
  checkIns: (CheckIn & { handledAt: Date | null })[]
}

const CHECK_IN_KEYS: Record<TandemCheckInAnswer, MessageKey> = {
  GOOD: 'tandem.checkInGood',
  OKAY: 'tandem.checkInOkay',
  TALK: 'tandem.checkInTalk',
}

/**
 * A running tandem, the same for both people: the next meeting first, because
 * a tandem is its meetings; then what they want to achieve, ideas, messages.
 * The words come from `t`: the portal's language, or German for a volunteer.
 */
export function PairPanel({
  t,
  intl,
  side,
  partnerName,
  shared,
  tandem,
  messagesHref,
  unread,
  now,
}: {
  t: Translator
  intl: string
  side: TandemSide
  partnerName: string
  /** What one wants and the other offers: decides which ideas are shown. */
  shared: readonly string[]
  tandem: PairPanelTandem
  /** The pair's conversation, a page of its own. */
  messagesHref: string
  unread: number
  now: Date
}) {
  const fields = { side, tandemId: tandem.id }
  const errors = {
    PAST: t('tandem.planErrorPast'),
    GONE: t('tandem.planErrorGone'),
    NOT_YOURS: t('tandem.planErrorGone'),
    NOT_ACTIVE: t('tandem.planErrorGone'),
  }
  const form = { errors, fallbackError: t('tandem.errorInvalid') }
  const view = planView(tandem.plans[0], side, now)
  const ideas = shared.flatMap((offer) => tandemIdea(t, offer) ?? [])
  const talkOpen = tandem.checkIns.some(
    (row) => row.party === side && row.answer === 'TALK' && !row.handledAt,
  )

  const propose = (
    <ActionForm
      {...form}
      action={proposeTandemMeeting}
      fields={fields}
      className="grid gap-3 sm:grid-cols-2"
    >
      <label className="block space-y-1 text-sm">
        <span className="text-ui-muted">{t('tandem.planWhen')}</span>
        <DateInput
          locale={intl}
          name="startsAt"
          type="datetime-local"
          min={toDatetimeLocalInput(now)}
          required
          className="input min-h-[44px] w-full"
        />
      </label>
      <label className="block space-y-1 text-sm">
        <span className="text-ui-muted">{t('tandem.planWhere')}</span>
        <input
          name="place"
          required
          maxLength={TANDEM_PLACE_MAX}
          className="input min-h-[44px] w-full"
        />
      </label>
      {tandem.meetings.length === 0 ? (
        <p className="text-sm text-ui-muted sm:col-span-2">{t('tandem.planWhereHint')}</p>
      ) : null}
      <SubmitButton
        pendingText={t('action.saving')}
        className="min-h-[44px] sm:col-span-2 sm:justify-self-start"
      >
        {t('tandem.planSend')}
      </SubmitButton>
    </ActionForm>
  )
  const answer = (value: string, label: string, primary = false) => (
    <ActionForm
      {...form}
      action={answerTandemMeeting}
      fields={{ ...fields, planId: 'plan' in view ? view.plan.id : '', answer: value }}
    >
      <button type="submit" className={`${primary ? 'btn-primary' : 'btn-outline'} min-h-[44px]`}>
        {label}
      </button>
    </ActionForm>
  )

  return (
    <section data-guide="pair" className="card space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-ui-text">
          {t('tandem.activeWith')} {partnerName}
        </h2>
        {tandem.startsOn ? (
          <p className="text-sm text-ui-muted">
            {t('tandem.since')} {formatDate(tandem.startsOn, intl)}
          </p>
        ) : null}
      </div>

      <Link href={messagesHref} className="btn-outline inline-flex min-h-[44px] items-center gap-2">
        <MessageSquare className="h-4 w-4" aria-hidden="true" />
        {t('tandem.threadTitle')}
        {unread > 0 ? (
          <span className="chip-neutral numeric">
            {unread} {t('messages.unread')}
          </span>
        ) : null}
      </Link>

      <div data-guide="meeting" className="tile space-y-3 p-4">
        <h3 className="font-semibold text-ui-text">
          {view.kind === 'HELD' ? t('tandem.planHeld') : t('tandem.planTitle')}
        </h3>
        {'plan' in view ? (
          <p className="text-ui-text">
            <span className="block font-medium">{formatMeetingTime(view.plan.startsAt, intl)}</span>
            {view.plan.place}
          </p>
        ) : (
          <p className="text-sm text-ui-muted">{t('tandem.planNone')}</p>
        )}
        {view.kind === 'NONE' ? propose : null}
        {view.kind === 'WAITING' ? (
          <>
            <p className="text-sm text-ui-muted">{t('tandem.planWaiting')}</p>
            {answer('cancel', t('tandem.planCancel'))}
          </>
        ) : null}
        {view.kind === 'ANSWER' ? (
          <>
            <p className="text-sm text-ui-muted">{t('tandem.planAnswer')}</p>
            <div className="flex flex-wrap gap-2">
              {answer('accept', t('tandem.planAccept'), true)}
              {answer('cancel', t('tandem.planCancel'))}
            </div>
            <Fold label={t('tandem.planOther')}>{propose}</Fold>
          </>
        ) : null}
        {view.kind === 'AGREED' ? (
          <>
            <p>
              <span className="chip chip-success">{t('tandem.planAgreed')}</span>
            </p>
            {answer('cancel', t('tandem.planCancel'))}
            <Fold label={t('tandem.planOther')}>{propose}</Fold>
          </>
        ) : null}
        {view.kind === 'HELD' ? (
          <div className="flex flex-wrap gap-2">
            {answer('met', t('tandem.planMet'), true)}
            {answer('missed', t('tandem.planMissed'))}
          </div>
        ) : null}
      </div>

      {checkInDue(tandem, tandem.checkIns, side, now) ? (
        <div className="tile space-y-3 p-4">
          <h3 className="font-semibold text-ui-text">{t('tandem.checkInTitle')}</h3>
          <div className="flex flex-wrap gap-2">
            {TANDEM_CHECK_IN_ANSWERS.map((value) => (
              <ActionForm
                key={value}
                {...form}
                action={tandemCheckInAnswer}
                fields={{ ...fields, answer: value }}
              >
                <button type="submit" className="btn-outline min-h-[44px]">
                  {t(CHECK_IN_KEYS[value])}
                </button>
              </ActionForm>
            ))}
          </div>
          <p className="text-sm text-ui-muted">{t('tandem.checkInHint')}</p>
        </div>
      ) : null}

      <div data-guide="goal">
        <h3 className="font-semibold text-ui-text">{t('tandem.focus')}</h3>
        <ActionForm
          {...form}
          action={saveTandemFocus}
          fields={fields}
          className="mt-2 flex flex-wrap items-center gap-2"
        >
          {/* Keyed by the saved value: the other person's change shows here too. */}
          <input
            key={tandem.focus ?? ''}
            name="focus"
            defaultValue={tandem.focus ?? ''}
            maxLength={TANDEM_FOCUS_MAX}
            aria-label={t('tandem.focus')}
            className="input min-h-[44px] min-w-0 flex-1 basis-56"
          />
          <button type="submit" className="btn-outline min-h-[44px]">
            {t('tandem.save')}
          </button>
        </ActionForm>
        <p className="mt-1 text-sm text-ui-muted">{t('tandem.focusHint')}</p>
      </div>

      {ideas.length > 0 ? (
        <div data-guide="ideas">
          <h3 className="font-semibold text-ui-text">{t('tandem.ideasTitle')}</h3>
          <ul className="mt-1 list-disc space-y-1 ps-5 text-sm text-ui-text">
            {ideas.map((idea) => (
              <li key={idea}>{idea}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {tandem.meetings.length > 0 ? (
        <ul className="text-sm">
          {tandem.meetings.map((meeting) => (
            <li key={meeting.id} className="border-t border-ui-border py-2">
              <span className="numeric text-ui-muted">{formatDate(meeting.metOn, intl)}</span>{' '}
              {meeting.note || t('tandem.met')}
            </li>
          ))}
        </ul>
      ) : null}

      <div className="border-t border-ui-border pt-2">
        <Fold label={t('tandem.logMeeting')}>
          <MeetingLogForm
            tandemId={tandem.id}
            side={side}
            locale={intl}
            labels={{
              metOn: t('tandem.metOn'),
              note: t('tandem.meetingNote'),
              noteHint: t('tandem.meetingNoteHint'),
              submit: t('tandem.save'),
              errors: {
                EMPTY: t('tandem.errorNoteEmpty'),
                TOO_LONG: t('tandem.errorNoteLong'),
                INVALID: t('tandem.errorInvalid'),
              },
            }}
          />
        </Fold>
        {talkOpen ? (
          <p className="flex min-h-[44px] items-center text-sm text-status-success-text">
            {t('tandem.talkSent')}
          </p>
        ) : (
          <ActionForm {...form} action={tandemCheckInAnswer} fields={{ ...fields, answer: 'TALK' }}>
            <button type="submit" className="min-h-[44px] text-sm font-medium text-action">
              {t('tandem.talkAction')}
            </button>
          </ActionForm>
        )}
        <Fold label={t('tandem.end')} quiet>
          <p className="mb-2 text-sm text-ui-muted">{t('tandem.endHint')}</p>
          <form action={endOwnTandemForm}>
            <input type="hidden" name="side" value={side} />
            <input type="hidden" name="tandemId" value={tandem.id} />
            <button type="submit" className="btn-outline min-h-[44px] text-status-error-text">
              {t('tandem.end')}
            </button>
          </form>
        </Fold>
      </div>
    </section>
  )
}

function Fold({
  label,
  quiet = false,
  children,
}: {
  label: string
  quiet?: boolean
  children: React.ReactNode
}) {
  return (
    <details>
      <summary
        className={`flex min-h-[44px] cursor-pointer items-center text-sm ${quiet ? 'text-ui-muted' : 'font-medium text-action'}`}
      >
        {label}
      </summary>
      <div className="pb-3 pt-1">{children}</div>
    </details>
  )
}
