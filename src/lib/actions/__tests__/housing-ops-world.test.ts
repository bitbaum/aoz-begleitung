import { readFileSync } from 'fs'
import { join } from 'path'

/**
 * Two worlds, for the housing/operations writes: every export of these Server
 * Action modules must keep the acting user inside their world — check the
 * named resident/unit (`assertInWorld`), match only that world's rows
 * (`…InWorld(` / `…WorldFilter(` in the query), stamp a new root row with
 * `viewerWorld(`, or refuse a persona outright (`assertRealWorldWriter`).
 *
 * Static on purpose, like `actions-are-guarded.test.ts`: a new export that
 * forgets the world fails here before it can let a /demo persona change a
 * real person's placement. The rule is mutation-checked at the bottom.
 */

const ACTIONS_DIR = join(process.cwd(), 'src', 'lib', 'actions')

const FILES = [
  'placements.ts',
  'incidents.ts',
  'maintenance.ts',
  'transfers.ts',
  'spots.ts',
  'housing.ts',
  'inspections.ts',
  'move-in.ts',
  'matching.ts',
  'governance.ts',
  'resident-links.ts',
]

const WORLD_IMPORT = /from '@\/lib\/simulation\/world'/
const WORLD_CHECK =
  /\b(assertInWorld|assertRealWorldWriter|viewerWorld)\(|\w*InWorld\(|\w*WorldFilter\(/

/** Exports that keep the world by delegating, and to what. Keep it short. */
const DELEGATES: Record<string, string> = {
  'transfers.ts:approveTransferRequest': 'reviewTransferRequest → residentIdInWorld',
  'transfers.ts:denyTransferRequest': 'reviewTransferRequest → residentIdInWorld',
  'inspections.ts:createInspectorAccount': 'provisionInspector(user, …) stamps isSimulated',
  'inspections.ts:inspectorOptions': 'listInspectors(user) → userWorldFilter',
  'governance.ts:defaultAgreementReviewDate': 'pure date arithmetic, reads no data',
  'resident-links.ts:addResidentLink':
    'insertResidentLink(user, …) → assertInWorld on both residents (lib/housing-ops/resident-links.ts)',
}

function exportsOf(source: string): { name: string; body: string }[] {
  const starts = [...source.matchAll(/^export async function (\w+)\(/gm)]
  return starts.map((match, i) => {
    const end = i + 1 < starts.length ? starts[i + 1].index : source.length
    return { name: match[1], body: source.slice(match.index, end) }
  })
}

function unchecked(file: string, source: string): string[] {
  return exportsOf(source)
    .filter(({ name, body }) => !WORLD_CHECK.test(body) && !(`${file}:${name}` in DELEGATES))
    .map(({ name }) => name)
}

describe('housing/operations writes keep to the acting user’s world', () => {
  it.each(FILES)('%s imports the world module', (file) => {
    expect(readFileSync(join(ACTIONS_DIR, file), 'utf8')).toMatch(WORLD_IMPORT)
  })

  it.each(FILES)('%s: every export checks the world', (file) => {
    const source = readFileSync(join(ACTIONS_DIR, file), 'utf8')
    expect({ file, unchecked: unchecked(file, source) }).toEqual({ file, unchecked: [] })
  })

  it('names no delegate that no longer exists', () => {
    for (const key of Object.keys(DELEGATES)) {
      const [file, name] = key.split(':')
      expect(readFileSync(join(ACTIONS_DIR, file), 'utf8')).toMatch(
        new RegExp(`^export async function ${name}\\(`, 'm'),
      )
    }
  })

  it('mutation: an export that drops its world check is flagged', () => {
    const source = readFileSync(join(ACTIONS_DIR, 'spots.ts'), 'utf8').replace(
      /await assertInWorld\(user, \{ housingUnitIds: \[data\.housingUnitId\] \}\)\n/,
      '',
    )
    expect(unchecked('spots.ts', source)).toContain('createSpot')
  })
})
