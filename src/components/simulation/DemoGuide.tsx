'use client'

import { useTransition } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import type { GuideStep } from '@bitbaum/sitekit/guide'
import { GUIDE_WORDS, GuideFilm, setGuide } from '@bitbaum/sitekit/guide/react'
import '@bitbaum/sitekit/guide.css'
import { BRAND } from '@/lib/config/brand'
import { GUIDES } from '@/lib/simulation/guides'
import { personaByKey } from '@/lib/simulation/personas'
import { GuideFeedback } from './GuideFeedback'

const CLASSES = { card: 'guide-card', primary: 'btn-primary' }
/** The recordings are German: a team that works in another language reads along instead. */
const VOICE = BRAND.staffLanguage === 'de' ? '/demo-voice' : undefined
const WORDS = BRAND.staffLanguage === 'de' ? GUIDE_WORDS.de : GUIDE_WORDS.en

/** Become another persona and arrive on a step's page: a full page load, like the bar's. */
function enterAs(step: GuideStep) {
  const form = document.createElement('form')
  form.method = 'POST'
  form.action = '/api/demo/sign-in'
  for (const [name, value] of [
    ['persona', step.as ?? ''],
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
 * The walkthrough of the role somebody chose, as a film over the real pages
 * (`@bitbaum/sitekit/guide`). Ours are the texts (`lib/simulation/guides.ts`),
 * changing sides, and the question at the end. German like the bar: it speaks
 * to whoever is looking at the demo.
 */
export function DemoGuide({ role }: { role: string }) {
  const pathname = usePathname()
  const search = useSearchParams().toString()
  const router = useRouter()
  const [, startMoving] = useTransition()
  return (
    <div data-presenter dir="ltr">
      <GuideFilm
        guides={GUIDES}
        offer={role}
        label={(id) => personaByKey(id)?.label ?? ''}
        isHere={(step) =>
          step.as === role &&
          // A step may name a part of a page (`?tab=`); without one, any part will do.
          step.path === (step.path.includes('?') ? `${pathname}?${search}` : pathname)
        }
        go={(step) =>
          step.as === role ? startMoving(() => router.push(step.path)) : enterAs(step)
        }
        voice={VOICE}
        words={WORDS}
        classes={CLASSES}
        lang={BRAND.staffLanguage}
        end={(id, close) => (
          <div className="space-y-4">
            <GuideFeedback role={id} />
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
      />
    </div>
  )
}
