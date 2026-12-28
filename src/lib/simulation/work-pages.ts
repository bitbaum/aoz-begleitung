import { BRAND, hasModule } from '@/lib/config/brand'
import { GUIDES, WORK_ROLES } from './guides'
import { personaByKey } from './personas'

/** The website's page for one role's work. */
export const WORK_PATH = '/arbeit'
export const workPath = (role: string) => `${WORK_PATH}/${role}`

/** A step's picture, made by `tests/launch/walkthrough.spec.ts` (SHOTS=…). */
export const workPicture = (role: string, step: number) => `${WORK_PATH}/${role}-${step + 1}.webp`

/** Only an organisation has a team whose work can be described; a shared flat does not. */
export const hasWorkPages = () => BRAND.landing === 'placement'

/** Every role whose work this operator's product covers, for the website. */
export function workRoles() {
  if (!hasWorkPages()) return []
  return WORK_ROLES.filter((key) => key !== 'tandem' || hasModule('tandem')).map((key) => {
    const guide = GUIDES[key]
    return { key, label: personaByKey(key)?.label ?? key, role: guide.role ?? '', guide }
  })
}
