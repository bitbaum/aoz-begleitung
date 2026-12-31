'use client'

import { useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import Link from '@/components/ui/Link'
import { ArrowRight, Check } from 'lucide-react'
import type { NextAnswer } from '@/lib/next/place'
import type { Step } from '@/lib/next/steps'
import { LaterMenu } from './LaterMenu'

type Shown = NextAnswer & { path: string; finished: Step | null }

/**
 * The thread through the day, on every page but the start page.
 *
 * It knows the page: on somebody's file it says what to do for them and when
 * that is done; once it is, it says so and names the next thing. Asked again
 * when the page changes, when the window comes back, and after every action
 * (`stamp` changes when the layout is rendered anew).
 */
export function NextBar({ stamp }: { stamp: string }) {
  const path = usePathname()
  const [shown, setShown] = useState<Shown | null>(null)
  const last = useRef<Shown | null>(null)
  const [round, setRound] = useState(0)
  const hidden = path === '/'

  useEffect(() => {
    const again = () => document.visibilityState === 'visible' && setRound((n) => n + 1)
    document.addEventListener('visibilitychange', again)
    return () => document.removeEventListener('visibilitychange', again)
  }, [])

  useEffect(() => {
    if (hidden) return
    const stop = new AbortController()
    const before = last.current?.path === path ? last.current : null
    const query = new URLSearchParams({ path })
    if (before?.here) query.set('was', before.here.id)
    fetch(`/api/next?${query}`, { signal: stop.signal })
      .then((response) => (response.ok ? (response.json() as Promise<NextAnswer>) : null))
      .then((answer) => {
        if (!answer) return
        const finished = answer.done ? (before?.here ?? null) : (before?.finished ?? null)
        last.current = { ...answer, path, finished }
        setShown(last.current)
      })
      // Without an answer the page works as before; the start page has it all.
      .catch(() => undefined)
    return () => stop.abort()
  }, [path, stamp, round, hidden])

  if (hidden) return null
  const now = shown?.path === path ? shown : null
  const step = now?.here ?? now?.next ?? null
  const finished = now?.finished ?? null
  const elsewhere = step && step.href.split(/[?#]/)[0] !== path

  return (
    <aside
      data-testid="next-bar"
      aria-label="Ihr nächster Schritt"
      aria-live="polite"
      // Finishing happens further down the page: the answer comes along.
      className={`mb-5 flex min-h-[4.5rem] flex-wrap items-center gap-x-3 gap-y-2 rounded-lg bg-action-soft px-4 py-3 print:hidden ${
        finished
          ? 'sticky top-[calc(var(--shell-top)+4rem)] z-20 shadow-overlay lg:top-[calc(var(--shell-top)+1rem)]'
          : ''
      }`}
    >
      <div className="min-w-0 flex-1 basis-56">
        {finished && (
          <p className="flex items-center gap-1.5 text-sm font-medium text-status-success-text">
            <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Erledigt: {finished.what}. <span className="font-normal">{finished.then}</span>
            </span>
          </p>
        )}
        {step ? (
          <>
            <p className="font-medium text-ui-text">
              <span className="text-action">{now?.here ? 'Hier zu tun' : 'Als Nächstes'}:</span>{' '}
              {step.what}
            </p>
            <p className="text-sm text-ui-muted">
              {now?.here && !elsewhere ? `Erledigt, wenn ${step.done}.` : step.why}
            </p>
          </>
        ) : (
          now && <p className="text-ui-muted">Für heute ist nichts mehr offen.</p>
        )}
      </div>
      {step && (
        <div className="ms-auto flex items-center gap-1">
          {step.tier !== 0 && now?.here && (
            <LaterMenu key={step.id} stepId={step.id} onDone={() => setRound((n) => n + 1)} />
          )}
          {elsewhere && (
            <Link href={step.href} className="btn-outline px-4">
              Öffnen
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
        </div>
      )}
    </aside>
  )
}
