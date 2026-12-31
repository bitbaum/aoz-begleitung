import { Check } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { PageHeader } from '@/components/ui/Page'
import { askForCvLook, practise } from '@/lib/actions/readiness'
import { loadCareerProfile } from '@/lib/career/data'
import { loadPreparation } from '@/lib/career/preparation'
import { cvHints, cvWaits, readinessOf, topicOf } from '@/lib/career/readiness'
import { STAFF_LANGUAGE } from '@/lib/config/staff-language'
import {
  ANSWER_MAX,
  CV_SEEN,
  INTERVIEW_QUESTIONS,
  questionTopic,
  READINESS_CLIENT,
  WORKPLACE_TOPICS,
  workplaceTopic,
} from '@/lib/config/readiness'
import type { MessageKey } from '@/lib/i18n'
import { getRequestTranslator } from '@/lib/i18n/request'
import { getPortalResident } from '@/lib/portal-auth'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getRequestTranslator()
  return { title: t('ready.title') }
}

/** Everything that helps before the first application, in one place. */
export default async function PortalReadyForWorkPage() {
  const me = await getPortalResident()
  if (!me) redirect('/login')
  const [{ t }, { profile, exists }, done] = await Promise.all([
    getRequestTranslator(),
    loadCareerProfile(me.id),
    loadPreparation(me.id),
  ])
  const steps = readinessOf(profile, done)
  const feedback = topicOf(done, CV_SEEN)
  const waits = cvWaits(done)
  const hints = exists ? cvHints(profile) : []

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('ready.title')}
        description={t('ready.subtitle')}
        backHref="/portal/opportunities"
        backLabel={t('nav.opportunities')}
      />

      <section className="card" data-guide="readiness">
        <ul className="divide-y divide-ui-border">
          {steps.map(({ step, done: isDone }) => {
            const { textKey, href } = READINESS_CLIENT[step]
            return (
              <li key={step}>
                <Link href={href} className="flex min-h-[52px] items-center gap-3 py-2">
                  <Mark done={isDone} />
                  <span className={isDone ? 'text-ui-muted' : 'font-medium text-ui-text'}>
                    {t(textKey)}
                  </span>
                  <span className="sr-only">{t(isDone ? 'ready.done' : 'ready.open')}</span>
                </Link>
              </li>
            )
          })}
        </ul>
        <p className="mt-3 text-sm text-ui-muted">{t('ready.noDuty')}</p>
      </section>

      <section id="cv" className="card scroll-mt-20 space-y-3">
        <h2 className="text-lg font-semibold text-ui-text">{t('ready.cvTitle')}</h2>
        {hints.length > 0 ? (
          <>
            <p className="text-sm text-ui-text">{t('ready.cvHints')}</p>
            <ul className="list-disc space-y-1 ps-5 text-sm text-ui-text">
              {hints.map((hint) => (
                <li key={hint}>{t(`ready.cv.${hint}` as MessageKey)}</li>
              ))}
            </ul>
          </>
        ) : null}
        {feedback?.note ? (
          <div className="tile p-3">
            <p className="eyebrow">{t('ready.cvFeedback')}</p>
            <p
              lang={STAFF_LANGUAGE}
              dir="auto"
              className="mt-1 whitespace-pre-line text-sm text-ui-text"
            >
              {feedback.note}
            </p>
          </div>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Link href="/portal/profile/career" className="btn-outline">
            {t('ready.cvEdit')}
          </Link>
          {!exists ? null : waits ? (
            <p role="status" className="chip chip-info self-center">
              {t('ready.cvAsked')}
            </p>
          ) : profile.shareWithCoaches ? (
            <form action={askForCvLook}>
              <button type="submit" className="btn-primary">
                {t('ready.cvAsk')}
              </button>
            </form>
          ) : (
            <p className="text-sm text-ui-muted">{t('ready.cvHidden')}</p>
          )}
        </div>
      </section>

      <section id="interview" data-guide="readiness-practice" className="card scroll-mt-20">
        <h2 className="text-lg font-semibold text-ui-text">{t('ready.interviewTitle')}</h2>
        <p className="mt-1 text-sm text-ui-muted">{t('ready.interviewHint')}</p>
        <div className="mt-3 divide-y divide-ui-border">
          {INTERVIEW_QUESTIONS.map((id) => {
            const topic = questionTopic(id)
            const mine = topicOf(done, topic)
            return (
              <Topic
                key={id}
                done={Boolean(mine)}
                title={t(`ready.q.${id}` as MessageKey)}
                tip={t(`ready.q.${id}.tip` as MessageKey)}
              >
                <form action={practise} className="space-y-3">
                  <input type="hidden" name="topic" value={topic} />
                  <label htmlFor={topic} className="label">
                    {t('ready.answer')}
                  </label>
                  <textarea
                    id={topic}
                    name="note"
                    rows={4}
                    dir="auto"
                    maxLength={ANSWER_MAX}
                    defaultValue={mine?.note ?? ''}
                    className="input"
                  />
                  <button type="submit" className="btn-primary">
                    {t('ready.practised')}
                  </button>
                </form>
              </Topic>
            )
          })}
        </div>
        <p className="mt-4 text-sm text-ui-text">
          {t('ready.withCoach')}{' '}
          <Link
            href="/portal/team#termine"
            className="inline-flex min-h-[44px] items-center text-action hover:underline"
          >
            {t('ready.withCoachAction')}
          </Link>
        </p>
      </section>

      <section id="workplace" className="card scroll-mt-20">
        <h2 className="text-lg font-semibold text-ui-text">{t('ready.workplaceTitle')}</h2>
        <p className="mt-1 text-sm text-ui-muted">{t('ready.workplaceHint')}</p>
        <div className="mt-3 divide-y divide-ui-border">
          {WORKPLACE_TOPICS.map((id) => {
            const topic = workplaceTopic(id)
            const known = Boolean(topicOf(done, topic))
            return (
              <Topic
                key={id}
                done={known}
                title={t(`ready.w.${id}` as MessageKey)}
                tip={t(`ready.w.${id}.tip` as MessageKey)}
              >
                <form action={practise}>
                  <input type="hidden" name="topic" value={topic} />
                  {known ? <input type="hidden" name="undo" value="1" /> : null}
                  <button type="submit" className={known ? 'btn-ghost' : 'btn-primary'}>
                    {t(known ? 'ready.undo' : 'ready.understood')}
                  </button>
                </form>
              </Topic>
            )
          })}
        </div>
      </section>
    </div>
  )
}

function Mark({ done }: { done: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
        done ? 'bg-action-soft text-action' : 'border border-ui-border-strong'
      }`}
    >
      {done ? <Check className="h-4 w-4" /> : null}
    </span>
  )
}

function Topic({
  title,
  tip,
  done,
  children,
}: {
  title: string
  tip: string
  done: boolean
  children: React.ReactNode
}) {
  return (
    <details className="py-1">
      <summary className="flex min-h-[52px] cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
        <Mark done={done} />
        <span className="font-medium text-ui-text">{title}</span>
      </summary>
      <div className="space-y-3 pb-4 ps-9">
        <p className="text-sm leading-relaxed text-ui-text">{tip}</p>
        {children}
      </div>
    </details>
  )
}
