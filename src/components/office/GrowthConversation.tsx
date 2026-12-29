import { GROWTH_WORDS, type Interview, type ProspectState } from '@bitbaum/adminkit/growth'
import { InterviewGuide } from '@bitbaum/adminkit/growth/react'
import { logInterview, markProspect } from '@/lib/actions/growth'
import { GUIDE_WORDS } from '@/lib/config/call-guide'
import { conversationGuide } from '@/lib/config/conversations'
import type { Known } from '@/lib/office/growth'
import { formatDate } from '@/lib/utils'
import { startOfZurichDay, toDatetimeLocalInput } from '@/lib/utils/local-time'

/** With somebody the seller knows: when we meet, what to ask, what they said. */
export function GrowthConversation({
  id,
  known,
  state,
  interviews,
  site,
}: {
  id: string
  known: Known
  state: ProspectState
  interviews: readonly Interview[]
  site: string
}) {
  const guide = conversationGuide({ ...known, site })
  const now = new Date()
  const today =
    state.meetingOn !== undefined &&
    startOfZurichDay(new Date(state.meetingOn)) <= startOfZurichDay(now)
  return (
    <div className="space-y-4 border-t border-ui-border pt-4">
      {interviews.map((talk) => (
        <section key={talk.at} className="space-y-3">
          <h3 className="font-medium text-ui-text">
            Gespräch vom {formatDate(new Date(talk.at))}
            {talk.helps ? ` · Hilft im Alltag: ${GROWTH_WORDS.de.helps[talk.helps]}` : ''}
          </h3>
          <dl className="space-y-2 text-sm">
            {guide.parts
              .filter((part) => talk.notes[part.id])
              .map((part) => (
                <div key={part.id}>
                  <dt className="text-ui-muted">{part.title}</dt>
                  <dd className="whitespace-pre-line text-ui-text">{talk.notes[part.id]}</dd>
                </div>
              ))}
            {talk.next ? (
              <div>
                <dt className="text-ui-muted">Abgemacht</dt>
                <dd className="whitespace-pre-line text-ui-text">{talk.next}</dd>
              </div>
            ) : null}
          </dl>
        </section>
      ))}
      <form action={markProspect} className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="kind" value="meeting" />
        <div>
          <label className="label" htmlFor={`${id}-on`}>
            Termin
          </label>
          <input
            id={`${id}-on`}
            key={state.meetingOn}
            name="on"
            type="datetime-local"
            required
            min={toDatetimeLocalInput(startOfZurichDay(now))}
            defaultValue={state.meetingOn ? toDatetimeLocalInput(new Date(state.meetingOn)) : ''}
            className="input"
          />
        </div>
        <button type="submit" className="btn-outline">
          {state.meetingOn ? 'Termin ändern' : 'Termin festhalten'}
        </button>
      </form>
      <details key={interviews.length} open={today} className="group/talk">
        <summary className="btn-outline w-fit cursor-pointer list-none">Gespräch führen</summary>
        <div className="pt-4">
          <InterviewGuide
            key={interviews.length}
            guide={guide}
            save={logInterview}
            id={id}
            draft={`${id}-${interviews.length}`}
            lang="de"
            words={GUIDE_WORDS}
          />
        </div>
      </details>
    </div>
  )
}
