import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/auth/shared/runtime', () => ({ sharedAuthEnabled: () => true }))
vi.mock('@/lib/auth/methods', () => ({
  aozMethods: () => ({ password: true, magicLink: true, passwordReset: true, passkey: false }),
}))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/login',
  useSearchParams: () => new URLSearchParams(),
}))

import { LoginScreen } from '../LoginScreen'
import { LOGIN_COPY } from '@/lib/constants/labels'
import { PUBLIC_LOCALE_IDS } from '@/lib/config/public-locales'

/**
 * The deepest <p> nesting in server markup. A browser closes an open <p> when
 * it meets another, so the DOM it builds no longer matches what React rendered
 * — hydration error #418 on every load. The string is React's own output, so
 * counting open and close tags reads the tree React meant, not the repaired one.
 */
function maxParagraphDepth(html: string): number {
  let depth = 0
  let max = 0
  for (const m of html.matchAll(/<(\/?)p(?=[\s>])/g)) {
    depth += m[1] ? -1 : 1
    max = Math.max(max, depth)
  }
  return max
}

describe('sign-in screen markup', () => {
  it('the helper sees a nested paragraph (guards the guard)', () => {
    expect(maxParagraphDepth('<p>a <p class="x">b</p></p>')).toBe(2)
    expect(maxParagraphDepth('<p>a</p><p>b</p><pre>c</pre>')).toBe(1)
  })

  for (const id of PUBLIC_LOCALE_IDS) {
    it(`never nests a <p> inside a <p> (${id})`, () => {
      const html = renderToStaticMarkup(<LoginScreen locale={id} searchParams={{}} />)
      expect(maxParagraphDepth(html)).toBe(1)
      // The "no access yet" sentence is still there, once.
      expect(html.split(LOGIN_COPY[id].noAccount).length - 1).toBe(1)
    })
  }
})
