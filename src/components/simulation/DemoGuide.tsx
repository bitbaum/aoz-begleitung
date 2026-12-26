'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { ArrowLeft, ArrowRight, Play, Volume2, VolumeX, X } from 'lucide-react'
import { GUIDES, voiceOf, type GuideStep } from '@/lib/simulation/guides'
import { personaByKey } from '@/lib/simulation/personas'
import { GuideFeedback } from './GuideFeedback'
import { setGuide, useGuide } from './guide-state'

/** How long to wait for a part of the page that is still loading. */
const SPOT_PATIENCE_MS = 8000

/** Become another persona and arrive on a step's page: a full page load, like the bar's. */
function enterAs(step: GuideStep) {
  const form = document.createElement('form')
  form.method = 'POST'
  form.action = '/api/demo/sign-in'
  for (const [name, value] of [
    ['persona', step.as],
    ['to', step.path],
  ]) {
    const input = document.createElement('input')
    input.type = 'hidden'
    input.name = name
    input.value = value
    form.append(input)
  }
  document.body.append(form)
  form.submit()
}

/**
 * Brings the part of the page a step is about into view, once it is there. It
 * is only looked at, never changed: marking an element while React is still
 * taking over the page made React complain and lost the mark again. The ring
 * is the `<style>` below.
 */
function useSpot(name: string | null) {
  useEffect(() => {
    if (!name) return
    let found: Element | null = null
    const find = () => {
      if (found?.isConnected) return
      // The same thing can exist twice, for phone and desktop: take the visible one.
      found =
        [...document.querySelectorAll(`[data-guide="${name}"]`)].find(
          (element) => element.getClientRects().length > 0,
        ) ?? null
      found?.scrollIntoView({ block: 'start' })
    }
    find()
    const observer = new MutationObserver(find)
    observer.observe(document.body, { childList: true, subtree: true })
    const timer = window.setTimeout(() => observer.disconnect(), SPOT_PATIENCE_MS)
    return () => {
      window.clearTimeout(timer)
      observer.disconnect()
    }
  }, [name])
}

/**
 * Plays a step's voice. A browser may refuse sound on a fresh page until
 * somebody taps; then the text is still there and the button plays it.
 */
function useVoice(file: string | null) {
  const audio = useRef<HTMLAudioElement | null>(null)
  useEffect(() => {
    if (!file) return
    const voice = new Audio(`/demo-voice/${file}.m4a`)
    audio.current = voice
    voice.play().catch(() => undefined)
    return () => {
      voice.pause()
      audio.current = null
    }
  }, [file])
  return () => {
    if (!audio.current) return
    audio.current.currentTime = 0
    audio.current.play().catch(() => undefined)
  }
}

/**
 * The walkthrough of the role somebody chose (`lib/simulation/guides.ts`): a
 * card beside the real product, never over it. Everything stays usable, and
 * whoever wanders off finds one button back. German like the bar: it speaks to
 * whoever is looking at the demo.
 */
export function DemoGuide({ role }: { role: string }) {
  const state = useGuide()
  const pathname = usePathname()
  const router = useRouter()
  const [moving, startMoving] = useTransition()
  const [leaving, setLeaving] = useState(false)

  const offered = state && !state.run && !state.quiet && !state.seen.includes(role)
  const run = state?.run ?? (offered ? { role, step: -1 } : null)
  const guide = run ? GUIDES[run.role] : undefined
  const isHere = (step?: GuideStep) => step?.as === role && step.path === pathname
  // Somebody who opens the next page without our button is simply one step on.
  const index =
    run &&
    guide &&
    run.step >= 0 &&
    !isHere(guide.steps[run.step]) &&
    isHere(guide.steps[run.step + 1])
      ? run.step + 1
      : (run?.step ?? -1)
  const step = guide?.steps[index]
  const here = isHere(step)

  useSpot(here && step ? step.spot : null)
  const replay = useVoice(here && run && state?.sound ? voiceOf(run.role, index) : null)

  if (!state || !run || !guide) return null
  const label = personaByKey(run.role)?.label ?? ''
  const count = guide.steps.length

  function go(next: number, sound = state?.sound ?? false) {
    if (!run || !guide) return
    const target = guide.steps[next]
    setGuide({
      run: { role: run.role, step: next },
      sound,
      ...(target ? {} : { seen: [...(state?.seen ?? []), run.role] }),
    })
    if (!target || isHere(target)) return
    if (target.as !== role) {
      setLeaving(true)
      enterAs(target)
    } else {
      startMoving(() => router.push(target.path))
    }
  }
  const close = () => setGuide({ run: null, quiet: true })

  return (
    <aside
      data-presenter
      data-testid="demo-guide"
      aria-label={`Rundgang ${label}`}
      lang="de"
      dir="ltr"
      className="guide-card"
    >
      {here && step && (
        <style>{`[data-guide="${step.spot}"] { outline: var(--guide-ring); outline-offset: 6px; border-radius: var(--radius-md); }`}</style>
      )}
      <div className="flex items-center gap-1">
        <p className="min-w-0 flex-1 truncate text-sm font-medium text-action">
          {step ? `${label} · ${index + 1} von ${count}` : `Rundgang ${label}`}
        </p>
        {step && (
          <button
            type="button"
            onClick={() => setGuide({ sound: !state.sound })}
            aria-pressed={state.sound}
            aria-label={state.sound ? 'Ton ausschalten' : 'Ton einschalten'}
            className="guide-icon"
          >
            {state.sound ? (
              <Volume2 className="h-5 w-5" aria-hidden="true" />
            ) : (
              <VolumeX className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        )}
        <button
          type="button"
          onClick={close}
          aria-label="Rundgang schliessen"
          className="guide-icon -me-2"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      {step ? (
        <>
          <p className="text-ui-text" aria-live="polite">
            {step.text}
          </p>
          <div className="mt-4 flex items-center gap-2">
            {index > 0 && (
              <button
                type="button"
                onClick={() => go(index - 1)}
                aria-label="Zurück"
                className="btn-ghost px-3"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
            {here && state.sound && (
              <button type="button" onClick={replay} className="btn-ghost px-3">
                <Play className="h-4 w-4" aria-hidden="true" />
                Nochmals
              </button>
            )}
            {here || moving || leaving ? (
              <button
                type="button"
                disabled={moving || leaving}
                onClick={() => go(index + 1)}
                className="btn-primary ms-auto"
              >
                {index + 1 < count ? 'Weiter' : 'Fertig'}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : (
              <button type="button" onClick={() => go(index)} className="btn-primary ms-auto">
                Zurück zum Rundgang
              </button>
            )}
          </div>
        </>
      ) : index < 0 ? (
        <>
          <p className="text-lg font-semibold leading-snug text-ui-text text-balance">
            {guide.problem}
          </p>
          <p className="mt-1 text-sm text-ui-muted">
            {count} Schritte, etwa eine Minute. Sie können jederzeit selbst weiterklicken.
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => go(0, true)} className="btn-primary px-3">
              <Volume2 className="h-4 w-4" aria-hidden="true" />
              Mit Ton
            </button>
            <button type="button" onClick={() => go(0, false)} className="btn-outline px-3">
              Ohne Ton
            </button>
          </div>
          <button type="button" onClick={close} className="btn-ghost mt-1 w-full">
            Lieber selbst umsehen
          </button>
        </>
      ) : (
        <div className="space-y-4">
          <GuideFeedback role={run.role} />
          <div className="grid grid-cols-2 gap-2">
            <a href="/demo" onClick={() => setGuide({ run: null })} className="btn-ghost px-2">
              Andere Rolle
            </a>
            <button type="button" onClick={close} className="btn-ghost px-2">
              Selbst umsehen
            </button>
          </div>
        </div>
      )}
    </aside>
  )
}
