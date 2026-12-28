'use client'

import { useEffect, useState } from 'react'
import type { Choice, SpotSet } from '@/lib/choices/types'

const NONE: Choice[] = []

/** The beds of the chosen home. Empty until they are known, or if they cannot be. */
export function useSpots(home: string, offer: SpotSet): Choice[] {
  const [spots, setSpots] = useState<{ home: string; list: Choice[] }>({ home: '', list: NONE })

  useEffect(() => {
    if (!home) return
    let current = true
    fetch(`/api/choices?${new URLSearchParams({ home, spots: offer })}`)
      .then((answer) => (answer.ok ? answer.json() : NONE))
      .catch(() => NONE) // The bed is optional everywhere: the home alone is enough.
      .then((list: Choice[]) => {
        if (current) setSpots({ home, list })
      })
    return () => {
      current = false
    }
  }, [home, offer])

  return spots.home === home ? spots.list : NONE
}
