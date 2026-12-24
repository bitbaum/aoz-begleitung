'use client'

import { useEffect } from 'react'
import { recordPresentationOpening } from '@/lib/actions/office'

/** Counts one opening per browser tab, once a person's browser has run the page. */
export function CountOpening({ linkId }: { linkId: string }) {
  useEffect(() => {
    const key = `presentation:${linkId}`
    try {
      if (sessionStorage.getItem(key)) return
      sessionStorage.setItem(key, '1')
    } catch {
      // Storage can be blocked; then a reload counts again.
    }
    void recordPresentationOpening(linkId)
  }, [linkId])
  return null
}
