'use client'

import Link from '@/components/ui/Link'
import { useRef, useState } from 'react'
import { BRAND } from '@/lib/config/brand'
import type { ImportAnswer } from '@/lib/people-import/answer'
import type { PlannedKind } from '@/lib/people-import/plan'

const KINDS: Record<PlannedKind, { label: string; chip: string }> = {
  new: { label: 'Neu', chip: 'chip-success' },
  fill: { label: 'Wird ergänzt', chip: 'chip-info' },
  known: { label: 'Schon vollständig', chip: '' },
  sameName: { label: 'Gleicher Name', chip: 'chip-warning' },
  skip: { label: 'Wird ausgelassen', chip: 'chip-warning' },
}
const SHOWN = 50

/** One list in, a preview of every person, and one click that writes it. */
export function PeopleImport() {
  const form = useRef<HTMLFormElement>(null)
  const [answer, setAnswer] = useState<ImportAnswer | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [sameName, setSameName] = useState(false)
  const [isAll, setAll] = useState(false)

  async function send(save: boolean) {
    if (!form.current) return
    const data = new FormData(form.current)
    if (save) data.set('save', '1')
    if (sameName) data.set('sameName', 'on')
    setBusy(true)
    setError(null)
    try {
      const response = await fetch('/api/import/residents', { method: 'POST', body: data })
      const body = await response.json()
      if (response.ok) setAnswer(body as ImportAnswer)
      else {
        setAnswer(null)
        setError(body.error)
      }
    } catch {
      setError('Keine Verbindung. Bitte versuchen Sie es noch einmal.')
    }
    setBusy(false)
  }

  const count = (kind: PlannedKind) => answer?.people.filter((p) => p.kind === kind).length ?? 0
  const writes = count('new') + count('fill') + (sameName ? count('sameName') : 0)
  // Whoever needs a look comes first.
  const people = [...(answer?.people ?? [])].sort(
    (a, b) => Number(b.notes.length > 0) - Number(a.notes.length > 0) || a.row - b.row,
  )
  const unread = answer?.columns.filter(({ fills }) => !fills) ?? []

  if (answer?.saved) {
    return (
      <section className="card space-y-4" role="status">
        <h2 className="text-lg font-semibold text-ui-text">Die Liste ist geladen</h2>
        <p className="text-ui-text">
          {answer.saved.created} neu, {answer.saved.filled} ergänzt. Als Nächstes bekommt jede
          Person ihren eigenen Zugang.
        </p>
        <div className="flex flex-wrap gap-2">
          <Link href="/residents/access" className="btn-primary">
            Zugänge verteilen
          </Link>
          <Link href="/residents" className="btn-outline">
            {BRAND.clientTermPlural}
          </Link>
        </div>
      </section>
    )
  }

  return (
    <div className="space-y-6">
      <form
        ref={form}
        className="card space-y-4"
        onChange={() => setAnswer(null)}
        onSubmit={(event) => {
          event.preventDefault()
          void send(false)
        }}
      >
        <div>
          <label htmlFor="people-file" className="label">
            Liste als Datei (Excel oder CSV)
          </label>
          <input
            id="people-file"
            name="file"
            type="file"
            accept=".xlsx,.csv,.txt"
            className="input"
          />
        </div>
        <div>
          <label htmlFor="people-text" className="label">
            oder hier einfügen
          </label>
          <textarea
            id="people-text"
            name="text"
            rows={5}
            className="input"
            placeholder="In Excel markieren, kopieren und hier einfügen. Die erste Zeile enthält die Überschriften."
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" disabled={busy} className="btn-primary">
            {busy ? 'Wird gelesen …' : 'Liste ansehen'}
          </button>
          <a href="/api/export/template" className="btn-ghost">
            Leere Vorlage
          </a>
        </div>
        <p className="text-sm text-ui-muted">Beim Ansehen wird noch nichts gespeichert.</p>
      </form>

      {error ? (
        <p role="alert" className="alert-error">
          {error}
        </p>
      ) : null}

      {answer ? (
        <section className="card space-y-4" aria-live="polite">
          <h2 className="text-lg font-semibold text-ui-text">Das passiert</h2>
          <ul className="flex flex-wrap gap-2">
            {(Object.keys(KINDS) as PlannedKind[])
              .filter((kind) => count(kind) > 0)
              .map((kind) => (
                <li key={kind} className={`chip ${KINDS[kind].chip}`}>
                  {KINDS[kind].label}: {count(kind)}
                </li>
              ))}
          </ul>
          {unread.length > 0 ? (
            <p className="text-sm text-ui-muted">
              Diese Spalten werden nicht übernommen: {unread.map((c) => c.heading).join(', ')}
            </p>
          ) : null}
          <p className="text-sm text-ui-muted">
            Was in einem Dossier schon steht, bleibt. Ergänzt werden nur leere Felder.
          </p>
          <ul className="divide-y divide-ui-border">
            {people.slice(0, isAll ? undefined : SHOWN).map((person) => (
              <li key={person.row} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                <span className="w-10 text-sm text-ui-muted">{person.row}</span>
                {person.residentId ? (
                  <Link
                    href={`/residents/${person.residentId}`}
                    target="_blank"
                    className="inline-flex min-h-[44px] items-center font-medium text-action"
                  >
                    {person.name}
                  </Link>
                ) : (
                  <span className="font-medium text-ui-text">{person.name}</span>
                )}
                <span className={`chip ${KINDS[person.kind].chip}`}>
                  {KINDS[person.kind].label}
                </span>
                {person.notes.length > 0 ? (
                  <span className="basis-full ps-[52px] text-sm text-ui-muted">
                    {person.notes.join('. ')}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
          {people.length > SHOWN && !isAll ? (
            <button type="button" className="btn-ghost" onClick={() => setAll(true)}>
              Alle {people.length} zeigen
            </button>
          ) : null}
          {count('sameName') > 0 ? (
            <label className="flex min-h-[44px] items-center gap-2 text-sm text-ui-text">
              <input
                type="checkbox"
                checked={sameName}
                onChange={(event) => setSameName(event.target.checked)}
              />
              Personen mit gleichem Namen sind andere Personen: trotzdem neu anlegen
            </label>
          ) : null}
          <button
            type="button"
            disabled={busy || writes === 0}
            className="btn-primary"
            onClick={() => send(true)}
          >
            {busy ? 'Wird gespeichert …' : `${writes} Personen übernehmen`}
          </button>
        </section>
      ) : null}
    </div>
  )
}
