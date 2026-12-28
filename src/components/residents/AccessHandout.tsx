'use client'

import { Printer } from 'lucide-react'
import { useState, useTransition } from 'react'
import { QrCode } from '@/components/ui/QrCode'
import { handOutAccess, type HandedOut } from '@/lib/actions/access'

interface Person {
  id: string
  name: string
  hasEmail: boolean
}

/** Pick people, one click: mails go out, and a sheet for everybody else is ready to print. */
export function AccessHandout({ people, isDemo }: { people: Person[]; isDemo: boolean }) {
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set())
  const [paper, setPaper] = useState(false)
  const [done, setDone] = useState<HandedOut | null>(null)
  const [error, setError] = useState(false)
  const [pending, start] = useTransition()

  const isAll = people.every(({ id }) => chosen.has(id))
  const mails = paper || isDemo ? 0 : people.filter((p) => chosen.has(p.id) && p.hasEmail).length
  const toggle = (id: string) =>
    setChosen((now) => {
      const next = new Set(now)
      if (!next.delete(id)) next.add(id)
      return next
    })

  if (done) {
    return (
      <section className="space-y-4">
        <div className="card space-y-3 print:hidden" role="status">
          <p className="text-ui-text">
            {done.mailed} E-Mails gesendet, {done.sheets.length} Blätter bereit.
          </p>
          {done.failed > 0 ? (
            <p className="alert-warning text-sm">
              Bei {done.failed} Personen hat es nicht geklappt. Sie stehen weiter auf der Liste.
            </p>
          ) : null}
          {isDemo ? (
            <p className="text-sm text-ui-muted">
              Das ist eine Demo: Die Codes auf diesen Blättern öffnen nichts.
            </p>
          ) : done.sheets.length > 0 ? (
            <p className="text-sm text-ui-muted">
              Bitte jetzt drucken. Aus Sicherheitsgründen sind die Codes später nicht mehr sichtbar.
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            {done.sheets.length > 0 ? (
              <button type="button" className="btn-primary" onClick={() => window.print()}>
                <Printer className="h-4 w-4" aria-hidden="true" />
                Blätter drucken
              </button>
            ) : null}
            <button
              type="button"
              className="btn-outline"
              onClick={() => {
                setDone(null)
                setChosen(new Set())
              }}
            >
              Zurück zur Liste
            </button>
          </div>
        </div>
        {done.sheets.map((sheet) => (
          <article
            key={sheet.id}
            lang={sheet.lang}
            dir={sheet.dir}
            className="card break-inside-avoid break-after-page space-y-4"
          >
            <h2 className="text-xl font-semibold text-ui-text">
              {sheet.welcome}, <bdi>{sheet.name}</bdi>
            </h2>
            <p className="text-ui-text">{sheet.body}</p>
            <QrCode text={sheet.url} title={sheet.name} />
            <p className="font-medium text-ui-text">{sheet.scan}</p>
            <p className="text-sm text-ui-muted">{sheet.hint}</p>
            <p className="text-sm text-ui-muted">
              {sheet.validUntil}. {sheet.personal}
            </p>
          </article>
        ))}
      </section>
    )
  }

  return (
    <section className="card space-y-4" data-guide="access">
      <label className="flex min-h-[44px] items-center gap-3 font-medium text-ui-text">
        <input
          type="checkbox"
          checked={isAll}
          onChange={() => setChosen(isAll ? new Set() : new Set(people.map(({ id }) => id)))}
        />
        Alle auf dieser Seite
      </label>
      <ul className="divide-y divide-ui-border border-y border-ui-border">
        {people.map((person) => (
          <li key={person.id}>
            <label className="flex min-h-[48px] items-center gap-3 text-ui-text">
              <input
                type="checkbox"
                checked={chosen.has(person.id)}
                onChange={() => toggle(person.id)}
              />
              <span className="min-w-0 flex-1">{person.name}</span>
              <span className="text-sm text-ui-muted">
                {person.hasEmail ? 'E-Mail' : 'Blatt mit Code'}
              </span>
            </label>
          </li>
        ))}
      </ul>
      <label className="flex min-h-[44px] items-center gap-3 text-sm text-ui-text">
        <input type="checkbox" checked={paper} onChange={() => setPaper(!paper)} />
        Für alle ein Blatt drucken, auch bei E-Mail-Adresse
      </label>
      {error ? (
        <p role="alert" className="alert-error text-sm">
          Das hat nicht geklappt. Bitte versuchen Sie es noch einmal.
        </p>
      ) : null}
      <button
        type="button"
        className="btn-primary"
        disabled={pending || chosen.size === 0}
        onClick={() =>
          start(async () => {
            setError(false)
            try {
              setDone(await handOutAccess([...chosen], paper))
            } catch {
              setError(true)
            }
          })
        }
      >
        {pending
          ? 'Wird vorbereitet …'
          : `${mails} E-Mails senden, ${chosen.size - mails} Blätter vorbereiten`}
      </button>
    </section>
  )
}
