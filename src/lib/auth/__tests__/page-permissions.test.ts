import fs from 'fs'
import path from 'path'
import { LINKED_PERMISSIONS, permissionForHref } from '../page-permissions'
import { isKnownPermission } from '@/lib/config/permission-descriptions'

/**
 * A link asks `permissionForHref` whether to be there; the page asks
 * `requirePermission`. Here both are read side by side, for every page, so a
 * link can neither hide a page somebody may open nor lead to a closed one.
 */
const SRC = path.resolve(__dirname, '../../..')
const ADMIN_DIR = path.join(SRC, 'app/(admin)')

const pages = fs
  .readdirSync(ADMIN_DIR, { recursive: true, encoding: 'utf8' })
  .filter((file) => file.endsWith('page.tsx'))
  .map((file) => ({
    file,
    href: `/${path
      .dirname(file)
      .replace(/^\.$/, '')
      .replace(/\/?\[\[\.\.\.\w+\]\]/, '')
      .replace(/\[\w+\]/g, 'some-id')}`,
    needs:
      /await requirePermission\('([^']+)'\)/.exec(
        fs.readFileSync(path.join(ADMIN_DIR, file), 'utf8'),
      )?.[1] ?? null,
  }))

describe('a link knows what the page behind it asks for', () => {
  it('finds the pages', () => expect(pages.length).toBeGreaterThan(50))

  it.each(pages)('$href', ({ file, href, needs }) => {
    // A client's file decides by itself, more finely than one permission.
    if (needs === null) expect([null, 'residents:read'], file).toContain(permissionForHref(href))
    else expect(permissionForHref(href), file).toBe(needs)
  })

  it('looks past a filter, a tab and an anchor', () => {
    expect(permissionForHref('/placements?status=active&overdue=1')).toBe('placements:read')
    expect(permissionForHref('/housing/abc#spots')).toBe('housing:read')
    expect(permissionForHref('https://example.org/housing')).toBeNull()
  })

  it('asks only for permissions that exist', () => {
    expect(LINKED_PERMISSIONS.filter((one) => !isKnownPermission(one))).toEqual([])
  })
})

describe('the team’s side uses the link that knows', () => {
  /** Pages without a signed-in team member around them: every link there is open. */
  const OTHER_SIDES =
    /^components\/(portal|marketing|auth|presentation)\/|^components\/(tandem\/MitmachenPage|ui\/(Link|Logo))\.tsx$/

  it('no page or component of the team imports next/link itself', () => {
    const wrong = ['app/(admin)', 'components']
      .flatMap((root) =>
        fs
          .readdirSync(path.join(SRC, root), { recursive: true, encoding: 'utf8' })
          .map((file) => path.join(root, file)),
      )
      .filter((file) => file.endsWith('.tsx') && !file.includes('__tests__'))
      .filter((file) => !OTHER_SIDES.test(file))
      .filter((file) => /from 'next\/link'/.test(fs.readFileSync(path.join(SRC, file), 'utf8')))
    expect(wrong).toEqual([])
  })
})
