'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Sparkles } from 'lucide-react'
import { AI_DISCLOSURE_HREF } from '@/lib/config/ai-disclosure'
import type { CareerProfile } from '@/lib/config/career'
import {
  applyProposal,
  defaultSelection,
  type CareerProposal,
  type ProposalSelection,
} from '@/lib/career/assist'
import { useLocale, useT } from '@/lib/i18n/LocaleProvider'
import { careerTranslator, type CareerKey } from '@/lib/i18n/career-labels'
import { TextBox } from '@/components/ui/TextBox'
import type { CvFile } from './CvPanel'

const AI_ERROR_KEYS: Record<string, CareerKey> = {
  tooShort: 'ai.error.tooShort',
  unavailable: 'ai.error.unavailable',
  unreadable: 'ai.error.unreadable',
  nothingFound: 'ai.error.nothingFound',
  unreadableFile: 'ai.error.unreadableFile',
  rateLimited: 'ai.error.rateLimited',
}

/**
 * "Fill in from a CV": paste the text or pick an uploaded file, get a
 * proposal, tick what is right, take it over into the UNSAVED form.
 *
 * Disclosed before the button is pressed, not after: who receives the text,
 * on what terms, and a link to the full statement. Nothing here saves.
 */
export function CvAssist({
  current,
  cvFiles,
  onApply,
}: {
  current: CareerProfile
  cvFiles: CvFile[]
  onApply: (next: CareerProfile) => void
}) {
  const t = useT()
  const c = careerTranslator(t)
  const locale = useLocale()
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [proposal, setProposal] = useState<CareerProposal | null>(null)
  const [selection, setSelection] = useState<ProposalSelection | null>(null)
  const [applied, setApplied] = useState(false)

  const readable = cvFiles.filter((file) => file.mimeType !== 'application/msword')

  async function ask(body: { text: string } | { documentId: string }) {
    setBusy(true)
    setError(null)
    setApplied(false)
    try {
      const response = await fetch('/api/portal/profile/career/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const result = await response.json().catch(() => ({}))
      if (!result.success) {
        setError(c(AI_ERROR_KEYS[result.code] ?? 'ai.error.unavailable'))
        return
      }
      setProposal(result.data)
      setSelection(defaultSelection(result.data, current))
    } catch {
      setError(c('ai.error.unavailable'))
    } finally {
      setBusy(false)
    }
  }

  function toggle(list: 'languages' | 'experience' | 'education', index: number) {
    setSelection((s) =>
      s
        ? {
            ...s,
            [list]: s[list].includes(index)
              ? s[list].filter((i) => i !== index)
              : [...s[list], index],
          }
        : s,
    )
  }

  function apply() {
    if (!proposal || !selection) return
    onApply(applyProposal(current, proposal, selection))
    setProposal(null)
    setSelection(null)
    setApplied(true)
  }

  const languageName = (code: string) => {
    try {
      return new Intl.DisplayNames([locale.intlTag], { type: 'language' }).of(code) ?? code
    } catch {
      return code
    }
  }

  return (
    <section className="card space-y-3">
      <h2 className="flex items-center gap-2 text-lg font-semibold text-ui-text">
        <Sparkles className="h-5 w-5" aria-hidden />
        {c('ai.title')}
      </h2>
      <p className="text-sm text-ui-muted">{c('ai.intro')}</p>
      <p className="rounded-lg bg-ui-subtle p-3 text-sm text-ui-text">
        {c('ai.disclosure')}{' '}
        <Link href={AI_DISCLOSURE_HREF} className="underline" target="_blank">
          {c('ai.disclosureLink')}
        </Link>
      </p>

      {!proposal && (
        <>
          <TextBox label={c('ai.pasteLabel')} value={text} onValueChange={setText} rows={5} />
          <button
            type="button"
            className="btn-secondary"
            disabled={busy || text.trim().length === 0}
            onClick={() => ask({ text })}
          >
            {busy ? c('ai.working') : c('ai.suggest')}
          </button>
          {readable.length > 0 && (
            <div>
              <p className="text-sm text-ui-muted">{c('ai.fromFile')}</p>
              <ul className="mt-1 space-y-1">
                {readable.map((file) => (
                  <li key={file.id}>
                    <button
                      type="button"
                      className="text-sm text-brand-primary underline disabled:opacity-50"
                      disabled={busy}
                      onClick={() => ask({ documentId: file.id })}
                    >
                      {file.fileName}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}

      {busy && proposal === null && (
        <p role="status" className="text-sm text-ui-muted">
          {c('ai.working')}
        </p>
      )}
      {error && (
        <div role="alert" className="alert-error">
          {error}
        </div>
      )}
      {applied && (
        <p role="status" className="alert-success">
          {c('ai.applied')}
        </p>
      )}

      {proposal && selection && (
        <div className="space-y-3">
          <h3 className="font-semibold text-ui-text">{c('ai.reviewTitle')}</h3>
          <p className="text-sm text-ui-muted">{c('ai.reviewHint')}</p>
          <ul className="space-y-2">
            {proposal.headline && (
              <Pick
                checked={selection.headline}
                onChange={() => setSelection({ ...selection, headline: !selection.headline })}
                title={c('headlineLabel')}
                detail={proposal.headline}
              />
            )}
            {proposal.summary && (
              <Pick
                checked={selection.summary}
                onChange={() => setSelection({ ...selection, summary: !selection.summary })}
                title={c('summaryLabel')}
                detail={proposal.summary}
              />
            )}
            {proposal.experience.map((job, i) => (
              <Pick
                key={`e${i}`}
                checked={selection.experience.includes(i)}
                onChange={() => toggle('experience', i)}
                title={job.role}
                detail={[
                  job.organisation,
                  job.place,
                  rangeText(job.from, job.current ? '…' : job.to),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              />
            ))}
            {proposal.education.map((entry, i) => (
              <Pick
                key={`d${i}`}
                checked={selection.education.includes(i)}
                onChange={() => toggle('education', i)}
                title={entry.what}
                detail={[entry.where, rangeText(entry.from, entry.to)].filter(Boolean).join(' · ')}
              />
            ))}
            {proposal.languages.map((lang, i) => (
              <Pick
                key={`l${i}`}
                checked={selection.languages.includes(i)}
                onChange={() => toggle('languages', i)}
                title={languageName(lang.code)}
                detail={lang.level === 'NATIVE' ? c('levelNative') : lang.level}
              />
            ))}
            {proposal.skills.length > 0 && (
              <Pick
                checked={selection.skills}
                onChange={() => setSelection({ ...selection, skills: !selection.skills })}
                title={c('skillsLabel')}
                detail={proposal.skills.join(', ')}
              />
            )}
            {proposal.drivingLicences.length > 0 && (
              <Pick
                checked={selection.drivingLicences}
                onChange={() =>
                  setSelection({ ...selection, drivingLicences: !selection.drivingLicences })
                }
                title={c('drivingLabel')}
                detail={proposal.drivingLicences.join(', ')}
              />
            )}
          </ul>
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn-primary" onClick={apply}>
              {c('ai.apply')}
            </button>
            <button
              type="button"
              className="btn-outline"
              onClick={() => {
                setProposal(null)
                setSelection(null)
              }}
            >
              {c('ai.discard')}
            </button>
          </div>
        </div>
      )}
    </section>
  )
}

function rangeText(from: string | null, to: string | null): string | null {
  if (!from && !to) return null
  return [from, to].filter(Boolean).join(' – ')
}

function Pick({
  checked,
  onChange,
  title,
  detail,
}: {
  checked: boolean
  onChange: () => void
  title: string
  detail: string | null
}) {
  return (
    <li>
      <label className="flex items-start gap-3 rounded-lg border border-ui-border p-3">
        <input type="checkbox" className="mt-1" checked={checked} onChange={onChange} />
        <span className="min-w-0">
          <span className="block text-sm font-medium text-ui-text">{title}</span>
          {detail && <span className="block text-sm text-ui-muted break-words">{detail}</span>}
        </span>
      </label>
    </li>
  )
}
