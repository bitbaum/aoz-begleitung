import fs from 'fs'
import path from 'path'
import {
  STAFF_ROLES,
  hasPermission,
  isExternalRole,
  type StaffCapabilities,
  type StaffRole,
} from '../role-policy'

/**
 * Nobody fills in a form that refuses them when they press save.
 *
 * Every page is read together with the components it uses. Where one of them
 * calls an action whose permission some reader of the page lacks, a file on the
 * way there has to decide by permission (`hasPermission`, `canWrite`,
 * `readOnly` …). It reads the source, so it proves that somebody thought of it,
 * not that the condition is right.
 */
const SRC = path.resolve(__dirname, '../../..')
const ACTIONS = path.join(SRC, 'lib/actions')
const PAGES = path.join(SRC, 'app/(admin)')

/** Offered only for a client, on pages where the prepared kind is another one. */
const NOT_SHOWN_THERE = new Set(['maintenance/[id]/page.tsx addApplicant'])

const read = (file: string) => fs.readFileSync(file, 'utf8')
const walk = (dir: string) => fs.readdirSync(dir, { recursive: true, encoding: 'utf8' })
const needOf = (source: string) => /requirePermission\(\s*'([^']+)'/.exec(source)?.[1]

const needsOfAction = new Map<string, string>()
for (const file of walk(ACTIONS).filter((f) => f.endsWith('.ts') && !f.includes('__tests__'))) {
  for (const part of read(path.join(ACTIONS, file)).split('export async function ').slice(1)) {
    const need = needOf(part)
    if (need) needsOfAction.set(/^\w+/.exec(part)![0], need)
  }
}

function resolve(from: string, target: string): string | null {
  const base = target.startsWith('@/')
    ? path.join(SRC, target.slice(2))
    : target.startsWith('.')
      ? path.resolve(path.dirname(from), target)
      : null
  if (!base) return null
  const found = ['.tsx', '.ts', '/index.ts', '/index.tsx'].find((end) => fs.existsSync(base + end))
  return found ? base + found : null
}

const colleagues = STAFF_ROLES.filter((role) => role !== 'ADMIN' && !isExternalRole(role))
const may = (role: StaffRole, permission: string) =>
  hasPermission(
    { role, scope: 'OWN_DOMAIN', isSystemAdmin: false } satisfies StaffCapabilities,
    permission,
  )
const DECIDES = /hasPermission\(|\bcan[A-Z]\w+|\bmay[A-Z]\w+|\breadOnly\b/

function refusedOn(page: string): string[] {
  const start = path.join(PAGES, page)
  const opens = needOf(read(start))
  const readers = colleagues.filter((role) => !opens || may(role, opens))
  const seen = new Set<string>()
  const refused: string[] = []
  const visit = (file: string, way: string[]) => {
    if (seen.has(file)) return
    seen.add(file)
    const files = [...way, file]
    for (const [, names, target] of read(file).matchAll(
      /import\s+(?!type)([\s\S]*?)\s+from '([^']+)'/g,
    )) {
      const next = resolve(file, target)
      if (!next) continue
      if (!next.startsWith(ACTIONS)) {
        if (next.endsWith('.tsx')) visit(next, files)
        continue
      }
      for (const action of names.match(/\w+/g) ?? []) {
        const need = needsOfAction.get(action)
        const lacking = need ? readers.filter((role) => !may(role, need)) : []
        if (lacking.length === 0 || files.some((one) => DECIDES.test(read(one)))) continue
        if (!NOT_SHOWN_THERE.has(`${page} ${action}`))
          refused.push(`${action} in ${path.relative(SRC, file)} refuses ${lacking.join(', ')}`)
      }
    }
  }
  visit(start, [])
  return refused
}

describe('no page offers what it would refuse', () => {
  it('finds the actions', () => expect(needsOfAction.size).toBeGreaterThan(60))

  it.each(walk(PAGES).filter((file) => file.endsWith('page.tsx')))('%s', (page) => {
    expect(refusedOn(page)).toEqual([])
  })
})
