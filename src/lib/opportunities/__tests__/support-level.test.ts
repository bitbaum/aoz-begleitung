import { readFileSync } from 'fs'
import { join } from 'path'
import {
  DEFAULT_SUPPORT_LEVEL,
  SUPPORT_LEVELS,
  getSupportLevel,
  mayApplyDirectly,
} from '../support-level'
import { getSupportLevel as careerGetSupportLevel } from '@/lib/career/support-level'

describe('support level — the help a client asks for, read by the board', () => {
  it('reads the client’s career profile — one source, no stub', () => {
    // Somebody who never chose keeps today’s model: contact only after acceptance.
    expect(DEFAULT_SUPPORT_LEVEL).toBe('WITH_A_COACH')
    expect(getSupportLevel).toBe(careerGetSupportLevel)
  })

  it('only "on my own" sees the contact and "apply directly"', () => {
    expect(SUPPORT_LEVELS.filter(mayApplyDirectly)).toEqual(['ON_MY_OWN'])
  })

  it('the portal board asks the seam, and only shows open contact when it allows', () => {
    const page = readFileSync(
      join(__dirname, '..', '..', '..', '..', 'src/app/portal/opportunities/page.tsx'),
      'utf8',
    )
    expect(page).toMatch(/mayApplyDirectly\(await getSupportLevel\(resident\.id\)\)/)
    expect(page).toMatch(/withOpenContact: applyDirectly/)
    const action = readFileSync(
      join(__dirname, '..', '..', '..', '..', 'src/lib/actions/board.ts'),
      'utf8',
    )
    expect(action).toMatch(
      /if \(!mayApplyDirectly\(await getSupportLevel\(residentId\)\)\) return 'error=locked'/,
    )
  })
})
