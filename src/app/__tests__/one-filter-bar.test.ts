import { readFileSync } from 'node:fs'
import { execSync } from 'node:child_process'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Every filtered list draws its filters with `components/lists/FilterBar`.
 *
 * On 2026-12-08 fourteen lists drew their filters seven different ways, each
 * having fixed something the others had not (44px targets, scrolling on a
 * phone, working without JavaScript, a clear-all link). One bar now carries
 * all of it; this scan keeps a page from growing an eighth way back.
 *
 * What it looks for — the shapes the old ad-hoc filters actually had:
 *   get-form     a <form method="get"> outside the bar
 *   search-box   a type="search" / name="q" input outside the bar
 *   filter-tabs  a tab row labelled as a filter (`UI_LABELS.filterNav`)
 *   chip-helper  a local FilterLink / CategoryLink / ChipRow / FilterChip
 *   self-link    a page linking to its OWN route with a query string —
 *                which is what a hand-written filter chip is
 *
 * The allow-list is per file AND per signature, and every entry says why the
 * shape is not a list filter. "It was here before" is not a reason.
 */

const ROOT = path.resolve(__dirname, '../../..')
const SCAN_DIRS = ['src/app', 'src/components']
/** The bar itself, and tests (which render ad-hoc markup on purpose). */
const OWNERS = ['src/components/lists/']

type Signature = 'get-form' | 'search-box' | 'filter-tabs' | 'chip-helper' | 'self-link'

export const ALLOWED: Record<string, Partial<Record<Signature, string>>> = {
  'src/components/matching/ResidentSelectorPanel.tsx': {
    'search-box':
      'a picker inside the matching wizard: it narrows whom to place, it is not a list page',
  },
  'src/components/forms/ChoiceField.tsx': {
    'search-box': 'finds one person or home inside a form field; nothing is listed or filtered',
  },
  'src/components/surveys/SurveyForms.tsx': {
    'search-box': 'picks a survey audience inside a form; nothing is listed or filtered',
  },
  'src/app/(admin)/directory/page.tsx': {
    'self-link': '?neu=1 and ?edit=<id> open the entry form on the same page; they filter nothing',
  },
  'src/app/(admin)/incidents/new/page.tsx': {
    'self-link':
      'resets a quick-capture preset on the new-incident FORM; it prefills, it filters nothing',
  },
  'src/app/(admin)/matching/page.tsx': {
    'self-link': '?unit=<id> chooses the flat to match for; a selection, not a filter',
  },
  'src/app/(admin)/opportunities/matching/page.tsx': {
    'search-box': 'finds the person to match a job for; a picker beside the jobs, not a list page',
  },
  'src/app/(admin)/tandems/page.tsx': {
    'self-link': '?open=<id> unfolds one row further down the same page; it filters nothing',
  },
}

function files(): string[] {
  const out = execSync(`git ls-files --cached --others --exclude-standard ${SCAN_DIRS.join(' ')}`, {
    cwd: ROOT,
    encoding: 'utf8',
  })
  return out
    .split('\n')
    .filter((f) => f.endsWith('.tsx'))
    .filter((f) => !f.includes('__tests__'))
    .filter((f) => !OWNERS.some((owner) => f.startsWith(owner)))
}

/** `/opportunities` for `src/app/(admin)/opportunities/page.tsx`; null for dynamic routes. */
export function routeOf(file: string): string | null {
  if (!file.startsWith('src/app/') || !file.endsWith('/page.tsx')) return null
  const segments = file
    .slice('src/app/'.length, -'/page.tsx'.length)
    .split('/')
    .filter((s) => !(s.startsWith('(') && s.endsWith(')')))
  if (segments.some((s) => s.startsWith('['))) return null
  return '/' + segments.join('/')
}

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
}

export function signaturesIn(file: string, source: string): Signature[] {
  const code = stripComments(source)
  const found = new Set<Signature>()
  if (/method=\{?\s*["'](get|GET)["']/.test(code)) found.add('get-form')
  if (/type=["']search["']|name=["']q["']/.test(code)) found.add('search-box')
  if (/\bfilterNav\b/.test(code)) found.add('filter-tabs')
  if (/function\s+(FilterLink|CategoryLink|ChipRow|FilterChip)\b/.test(code))
    found.add('chip-helper')
  const route = routeOf(file)
  if (route) {
    const escaped = route.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    if (new RegExp(`href=\\{?\\s*[\`'"]${escaped}\\?`).test(code)) found.add('self-link')
  }
  return [...found]
}

describe('one filter bar for every list', () => {
  it('no page or component draws its own filter markup', () => {
    const offenders: string[] = []
    for (const file of files()) {
      const source = readFileSync(path.join(ROOT, file), 'utf8')
      for (const signature of signaturesIn(file, source)) {
        if (ALLOWED[file]?.[signature]) continue
        offenders.push(`${file}: ${signature}`)
      }
    }
    expect(
      offenders,
      'Draw filters with <FilterBar> from components/lists (see its header). An allow-list entry needs a reason that says why this is not a list filter.',
    ).toEqual([])
  })

  it('every allow-list entry still matches something, so dead entries cannot pile up', () => {
    const stale: string[] = []
    for (const [file, entries] of Object.entries(ALLOWED)) {
      let source = ''
      try {
        source = readFileSync(path.join(ROOT, file), 'utf8')
      } catch {
        stale.push(`${file}: file is gone`)
        continue
      }
      const present = signaturesIn(file, source)
      for (const signature of Object.keys(entries) as Signature[]) {
        if (!present.includes(signature)) stale.push(`${file}: ${signature}`)
      }
    }
    expect(stale).toEqual([])
  })

  // Guards the guard: each signature fires on the shape it names.
  it.each([
    ['get-form', 'src/app/portal/x/page.tsx', '<form method="get" action="/x">'],
    ['search-box', 'src/app/portal/x/page.tsx', '<input type="search" name="term" />'],
    ['filter-tabs', 'src/app/(admin)/x/page.tsx', '<TabLinkGroup label={UI_LABELS.filterNav}>'],
    ['chip-helper', 'src/app/portal/x/page.tsx', 'function FilterLink({ href }) { return null }'],
    [
      'self-link',
      'src/app/(admin)/maintenance/page.tsx',
      '<TabLink href="/maintenance?status=OPEN" />',
    ],
    [
      'self-link',
      'src/app/portal/activities/page.tsx',
      'href={`/portal/activities?category=${v}`}',
    ],
  ] as const)('detects %s', (signature, file, source) => {
    expect(signaturesIn(file, source)).toContain(signature)
  })

  it('ignores prose about the shapes, and links to other pages', () => {
    expect(
      signaturesIn('src/app/portal/x/page.tsx', '// a <form method="get"> used to be here'),
    ).toEqual([])
    expect(
      signaturesIn('src/app/(admin)/x/page.tsx', '<Link href="/matching?resident=1" />'),
    ).toEqual([])
    expect(routeOf('src/app/(admin)/housing/[id]/page.tsx')).toBeNull()
  })
})
