import { readdirSync, readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'

/**
 * The engine must stay movable into a shared package: no app imports (`@/`),
 * no Next, no database, no clock. This scans its own sources.
 */
const DIR = join(__dirname, '..')
const sources = readdirSync(DIR)
  .filter((f) => f.endsWith('.ts'))
  .map((f) => ({ file: f, text: readFileSync(join(DIR, f), 'utf8') }))

export function impurities(text: string): string[] {
  const found: string[] = []
  for (const match of text.matchAll(/(?:from|import)\s+'([^']+)'/g)) {
    const spec = match[1]
    if (spec.startsWith('.') || spec === '@bitbaum/whenkit') continue
    found.push(spec)
  }
  if (/new Date\(\)|Date\.now\(\)/.test(text)) found.push('reads the clock')
  return found
}

describe('lib/chores/engine is pure', () => {
  it('imports only itself and whenkit, and never reads the clock', () => {
    expect(sources.length).toBeGreaterThanOrEqual(4)
    for (const { file, text } of sources)
      expect({ file, bad: impurities(text) }).toEqual({ file, bad: [] })
  })

  it('would catch an app import or a clock read', () => {
    expect(impurities("import { db } from '@/lib/db'")).toEqual(['@/lib/db'])
    expect(impurities("import x from 'next/server'")).toEqual(['next/server'])
    expect(impurities('const now = new Date()')).toEqual(['reads the clock'])
    expect(impurities("import '@/lib/db'")).toEqual(['@/lib/db'])
  })
})
