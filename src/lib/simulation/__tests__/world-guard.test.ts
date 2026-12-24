/**
 * Two worlds, enforced statically: every staff page and API route that reads
 * person-linked data must keep its viewer inside their world.
 *
 * "Person-linked" is derived, not listed: a table is protected when it IS a
 * resident, unit or volunteer, or when it carries a `residentId`,
 * `housingUnitId`, `placementId`, `applicationId`, `inspectionId`, `tandemId`,
 * `volunteerId`, `requestId`, `postId`, `postedById` or `reporterId` column. A new table with such a column is
 * protected the day it lands.
 *
 * A file "reads" a protected table when it queries it directly
 * (`db.query.x`, `.from(x)`), or imports a `src/lib` module that does. It
 * passes when it imports `@/lib/simulation/world`, or when it is on the
 * allow-list below WITH a reason. The rule itself is mutation-tested at the
 * bottom: the scanner must flag a file that drops the world import.
 */
import { readFileSync, readdirSync, statSync } from 'fs'
import { join, relative } from 'path'
import { getTableColumns, getTableName, isTable } from 'drizzle-orm'
import * as schema from '@/lib/db/schema'

const ROOT = join(__dirname, '..', '..', '..', '..')
const SRC = join(ROOT, 'src')

const LINK_COLUMNS = [
  'residentId',
  'housingUnitId',
  'placementId',
  'applicationId',
  'inspectionId',
  'tandemId',
  'volunteerId',
  'requestId',
  'subjectResidentId',
  // S6 marketplace: photos and reports hang off a post, a post off its poster.
  'postId',
  'postedById',
  'reporterId',
]
const ALWAYS_PROTECTED = ['resident', 'housingUnit', 'tandemVolunteer']

/** JS export names of every person-linked table. */
export function protectedTables(): string[] {
  const names: string[] = []
  for (const [exportName, value] of Object.entries(schema)) {
    if (!isTable(value)) continue
    const columns = Object.keys(getTableColumns(value))
    if (
      ALWAYS_PROTECTED.includes(exportName) ||
      (columns.includes('isSimulated') && exportName !== 'user') ||
      columns.some((c) => LINK_COLUMNS.includes(c))
    ) {
      names.push(exportName)
    }
    void getTableName
  }
  return names.sort()
}

function walk(dir: string, match: (file: string) => boolean): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) {
      if (entry === '__tests__' || entry === 'node_modules') continue
      out.push(...walk(full, match))
    } else if (match(full)) out.push(full)
  }
  return out
}

/** Does this source query a protected table directly? */
export function readsProtectedDirectly(source: string, tables: readonly string[]): boolean {
  for (const table of tables) {
    const t = table.replace(/[$]/g, '\\$')
    if (new RegExp(`db\\.query\\.${t}\\b`).test(source)) return true
    if (new RegExp(`\\.from\\(\\s*${t}\\s*\\)`).test(source)) return true
    // `import { resident as residentTable }` then `.from(residentTable)`
    const alias = new RegExp(`\\b${t}\\s+as\\s+(\\w+)`).exec(source)
    if (alias && new RegExp(`\\.from\\(\\s*${alias[1]}\\s*\\)`).test(source)) return true
  }
  return false
}

const NOT_PERSON_DATA = [
  '@/lib/simulation/world',
  '@/lib/auth',
  '@/lib/auth/index',
  '@/lib/auth/account',
  '@/lib/portal-auth',
]

const WORLD_IMPORT = /from '@\/lib\/simulation\/world'/

/** `@/lib/x/y` specifiers imported by a source. */
function libImports(source: string): string[] {
  return [...source.matchAll(/from '(@\/lib\/[^']+)'/g)].map((m) => m[1])
}

/** The `src/lib` modules (as `@/lib/...` specifiers) that read protected tables. */
export function personDataModules(tables: readonly string[]): Set<string> {
  const modules = new Set<string>()
  for (const file of walk(join(SRC, 'lib'), (f) => /\.tsx?$/.test(f))) {
    const source = readFileSync(file, 'utf8')
    if (!readsProtectedDirectly(source, tables)) continue
    // A module that applies the world itself does not taint its callers.
    if (WORLD_IMPORT.test(source)) continue
    const spec = '@/' + relative(SRC, file).replace(/\.tsx?$/, '')
    modules.add(spec)
    if (spec.endsWith('/index')) modules.add(spec.slice(0, -'/index'.length))
  }
  // The world module is the filter itself. The identity modules resolve the
  // SIGNED-IN person (their own row) and never list anyone else's.
  for (const spec of NOT_PERSON_DATA) modules.delete(spec)
  // Server actions are their own surface: a page importing one only hands
  // it to a form. Each write checks the world itself (`assertInWorld`).
  for (const spec of [...modules]) if (spec.startsWith('@/lib/actions')) modules.delete(spec)
  return modules
}

export type Verdict = 'ok' | 'violation' | 'allowed'

export function verdictFor(
  source: string,
  tables: readonly string[],
  modules: ReadonlySet<string>,
  allowed: boolean,
): Verdict {
  const reads =
    readsProtectedDirectly(source, tables) || libImports(source).some((spec) => modules.has(spec))
  if (!reads) return 'ok'
  if (WORLD_IMPORT.test(source)) return 'ok'
  return allowed ? 'allowed' : 'violation'
}

/**
 * Files that read person-linked data WITHOUT the world filter, and why that is
 * right. Paths relative to the repo root. Keep reasons concrete.
 */
const ALLOW_LIST: Record<string, string> = {
  // Auth plumbing reads User/Account rows by the signed-in identity only.
  'src/app/api/auth/handover/route.ts': 'reads the signed-in account only',
  'src/app/api/auth/impersonate/route.ts':
    'system admins only; SIMULATED_WITHHELD denies it to every persona',
  'src/app/api/auth/invite/route.ts':
    'users:manage only; SIMULATED_WITHHELD denies it to every persona',
  'src/app/api/auth/register/route.ts': 'claims the caller’s own invite',
  // The portal reads the signed-in client's OWN household; a simulated client
  // lives in a simulated flat, so their household is simulated by construction.
  'src/app/api/portal/apartment/route.ts': 'the caller’s own household only',
  'src/app/api/portal/chores/route.ts': 'the caller’s own household only',
  'src/app/api/portal/chores/[id]/route.ts': 'the caller’s own household only',
  'src/app/api/portal/chores/[id]/attention/route.ts': 'the caller’s own household only',
  'src/app/api/portal/chores/[id]/complaint/route.ts': 'the caller’s own household only',
  'src/app/api/portal/chores/[id]/complete/route.ts': 'the caller’s own household only',
  'src/app/api/portal/chores/[id]/request/route.ts': 'the caller’s own household only',
  'src/app/api/portal/chores/[id]/request/[requestId]/route.ts': 'the caller’s own household only',
  'src/app/api/portal/chores/[id]/exempt/route.ts': 'the caller’s own round in their own household',
  'src/app/api/portal/chores/pauses/route.ts': 'the caller’s own pause in their own household',
  'src/app/api/portal/complaints/route.ts': 'the caller’s own resident row only',
  'src/app/api/portal/expenses/route.ts': 'the caller’s own household only',
  'src/app/api/portal/expenses/[id]/route.ts': 'the caller’s own household only',
  'src/app/api/portal/messages/route.ts': 'the caller’s own thread only',
  'src/app/api/portal/preferences/route.ts': 'the caller’s own resident row only',
  'src/app/api/portal/profile/route.ts': 'the caller’s own resident row only',
  'src/app/api/portal/profile/photo/route.ts': 'the caller’s own resident row only',
  'src/app/api/portal/profile/career/route.ts': 'the caller’s own career profile only',
  'src/app/api/portal/profile/career/extract/route.ts': 'the caller’s own documents only',
  'src/app/api/portal/profile/cv/route.ts': 'the caller’s own documents only',
  'src/app/api/portal/proposals/route.ts': 'the caller’s own household only',
  'src/app/api/portal/proposals/vote/route.ts': 'the caller’s own household only',
  'src/app/api/portal/report/route.ts': 'the caller’s own household only',
  'src/app/api/portal/residents/[id]/photo/route.ts':
    'only residents of the caller’s own flat or building; residentRelation never crosses worlds',
  'src/app/api/portal/rules/route.ts': 'the caller’s own household only',
  'src/app/api/portal/marketplace/posts/[id]/photos/route.ts':
    'only the poster’s own post (postedById = the caller)',
  'src/app/api/portal/satisfaction/route.ts': 'the caller’s own resident row only',
  'src/app/api/portal/settlements/route.ts': 'the caller’s own household only',
  'src/app/api/auth/household/route.ts': 'the caller’s own household only',
  'src/app/api/auth/claim/route.ts': 'redeems the caller’s own claim link',
  'src/app/api/auth/claim-invite/route.ts': 'redeems the caller’s own claim link',
  'src/app/api/notifications/unsubscribe/route.ts': 'a signed token for one recipient only',
  'src/app/api/demo/sign-in/route.ts': 'reads persona rows, which are simulated by definition',
  'src/app/api/import/residents/route.ts':
    'system:configure only; SIMULATED_WITHHELD denies it to every persona, imports are real',
  'src/app/api/cron/notifications/route.ts':
    'no viewer (cron secret); its staff-alert queries live in lib/notifications/staff-alerts.ts, pinned real-world by staff-alerts-world.test.ts',
  'src/app/api/partner/[token]/form-assist/route.ts': 'a partner organisation’s own draft only',
  'src/app/(admin)/konto/page.tsx': 'the signed-in account only',
  'src/app/(admin)/settings/page.tsx':
    'system settings; SIMULATED_WITHHELD denies configuring to every persona',
  'src/app/(admin)/audit/page.tsx': 'system admins only; denied to every persona',
}

/** Lists of people, flats and volunteers: the tables a page may never list unfiltered. */
const LISTED = ['resident', 'housingUnit', 'tandemVolunteer']

/**
 * Every LIST query on a person, flat or volunteer that names no world.
 *
 * The file-level rule above passes a page the moment it imports the world for
 * ANY query. That let four through until 2026-12-24: the flat page and the
 * person page filtered their own subject and then offered «Wer passt hierher»
 * from both worlds, so a /demo persona was shown real, unplaced clients.
 *
 * A query is fine when its arguments name the world, or pass a variable whose
 * own definition does (followed up to three steps).
 */
export function unfilteredLists(source: string): string[] {
  const found: string[] = []
  const definition = (name: string): string => {
    const at = source.search(new RegExp(`\\bconst ${name}\\b`))
    if (at < 0) return ''
    const end = source.indexOf('\n\n', at)
    return source.slice(at, end < 0 ? undefined : end)
  }
  const namesWorld = (text: string, depth = 0): boolean => {
    if (/World/.test(text)) return true
    if (depth === 3) return false
    return [
      ...new Set(
        text.match(/\b[a-z]\w*(?:Filter|Where|where|onditions|InWorld)\b|\bwhere\b/g) ?? [],
      ),
    ]
      .filter((name) => name !== 'where' || /[{,]\s*where\s*[,}]/.test(text))
      .some((name) => {
        const body = definition(name)
        return body !== '' && body !== text && namesWorld(body, depth + 1)
      })
  }
  for (const table of LISTED) {
    for (const match of source.matchAll(new RegExp(`db\\.query\\.${table}\\.findMany\\(`, 'g'))) {
      const open = match.index + match[0].length - 1
      let depth = 0
      let end = open
      for (; end < source.length; end++) {
        if (source[end] === '(') depth++
        if (source[end] === ')' && --depth === 0) break
      }
      if (!namesWorld(source.slice(open, end))) {
        found.push(`${table} (line ${source.slice(0, match.index).split('\n').length})`)
      }
    }
  }
  return found
}

function scannedFiles(): string[] {
  const admin = walk(join(SRC, 'app', '(admin)'), (f) => /\/page\.tsx$|\/route\.ts$/.test(f))
  const api = walk(join(SRC, 'app', 'api'), (f) => /\/route\.ts$/.test(f))
  return [...admin, ...api].map((f) => relative(ROOT, f)).sort()
}

describe('two worlds — every person-linked surface applies the world filter', () => {
  const tables = protectedTables()
  const modules = personDataModules(tables)

  it('derives a real list of protected tables', () => {
    for (const name of [
      'resident',
      'housingUnit',
      'placement',
      'incident',
      'maintenanceRequest',
      'tandemVolunteer',
      'marketplacePost',
      'marketplacePhoto',
      'marketplaceReport',
    ]) {
      expect(tables).toContain(name)
    }
  })

  it('every page and API route reading such a table filters by world or says why not', () => {
    const violations = scannedFiles().filter(
      (file) =>
        verdictFor(readFileSync(join(ROOT, file), 'utf8'), tables, modules, file in ALLOW_LIST) ===
        'violation',
    )
    expect(violations).toEqual([])
  })

  it('every LIST of people or flats names the world itself, not just its file', () => {
    const assistant = walk(join(SRC, 'lib', 'ai'), (f) => /\.ts$/.test(f)).map((f) =>
      relative(ROOT, f),
    )
    const violations = [...scannedFiles(), ...assistant]
      .filter((file) => !(file in ALLOW_LIST))
      .flatMap((file) =>
        unfilteredLists(readFileSync(join(ROOT, file), 'utf8')).map((hit) => `${file}: ${hit}`),
      )
    expect(violations).toEqual([])
  })

  it('the per-query scanner flags a bare list beside a filtered one', () => {
    const filtered = 'db.query.resident.findMany({ where: residentWorldFilter(viewer) })'
    const bare = "db.query.resident.findMany({ where: eq(resident.status, 'ACTIVE') })"
    expect(unfilteredLists(filtered)).toEqual([])
    expect(unfilteredLists(`${filtered}\n${bare}`)).toEqual(['resident (line 2)'])
    expect(
      unfilteredLists(
        'const unitFilter = and(unitWorldFilter(v))\n\ndb.query.housingUnit.findMany({ where: unitFilter })',
      ),
    ).toEqual([])
  })

  it('the allow-list carries no dead entries', () => {
    const files = new Set(scannedFiles())
    const dead = Object.keys(ALLOW_LIST).filter((file) => !files.has(file))
    expect(dead).toEqual([])
    for (const reason of Object.values(ALLOW_LIST)) expect(reason.length).toBeGreaterThan(10)
  })

  describe('the scanner itself (mutation check)', () => {
    const direct = `import { db, resident } from '@/lib/db'\nconst r = await db.query.resident.findMany()`
    const aliased = `import { placement as p } from '@/lib/db'\nawait db.select().from(p)`
    const viaModule = `import { listPlacements } from '@/lib/fake/placements'`
    const fakeModules = new Set(['@/lib/fake/placements'])
    const withWorld = (src: string) =>
      `import { residentWorldFilter } from '@/lib/simulation/world'\n${src}`

    it.each([
      ['a direct query', direct],
      ['an aliased .from()', aliased],
      ['a person-data module', viaModule],
    ])('flags %s without the world import', (_label, src) => {
      expect(verdictFor(src, tables, fakeModules, false)).toBe('violation')
    })

    it.each([direct, aliased, viaModule])(
      'passes the same file once it imports the world',
      (src) => {
        expect(verdictFor(withWorld(src), tables, fakeModules, false)).toBe('ok')
      },
    )

    it('an allow-listed file is reported as allowed, not ok', () => {
      expect(verdictFor(direct, tables, fakeModules, true)).toBe('allowed')
    })

    it('a real page loses its world import → the guard fails', () => {
      const file = 'src/app/(admin)/residents/page.tsx'
      const stripped = readFileSync(join(ROOT, file), 'utf8').replace(
        /^import[^\n]*'@\/lib\/simulation\/world'\n/m,
        '',
      )
      expect(verdictFor(stripped, tables, modules, false)).toBe('violation')
    })
  })
})
