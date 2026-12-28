/**
 * The demo personas: one simulated person per role, so AOZ staff (job coach,
 * volunteering coordinator, reference person, housing manager) and the owner
 * can see EXACTLY what that role sees — nothing more, because each persona
 * holds the normal permissions of its role (`lib/auth/role-policy.ts`).
 *
 * SSOT for both the seed (`scripts/db/seed-simulation.ts` creates one row per
 * persona, `isSimulated = true`) and `/demo` (lists the personas whose row
 * exists). A persona is found by its record code, which is an internal
 * identifier only: since 2026-12 nobody signs in with a code.
 *
 * `INSPEKTION` and `TANDEM` are roles added by other streams of the same
 * release. They are named by string so this compiles before they exist; the
 * seed skips a persona whose role the database does not know yet, and /demo
 * shows only personas that were seeded.
 */
import { isStaffRole } from '@/lib/auth/role-policy'
import { BRAND } from '@/lib/config/brand'
import { isOwnJob, titleOf } from '@/lib/config/desks'

export type PersonaSide = 'staff' | 'resident'

export interface DemoPersona {
  /** Stable key in URLs and tickets. */
  key: string
  side: PersonaSide
  /** What the role card says (German staff vocabulary). */
  label: string
  /** One line: what this person's day is. */
  description: string
  /** The invented person's name. */
  name: string
  /** Staff role by string (S3/S4 roles may not exist yet); absent for the client. */
  role?: string
  scope?: 'OWN_DOMAIN' | 'ALL_DOMAINS'
  isSystemAdmin?: boolean
}

const ALL_PERSONAS: readonly DemoPersona[] = [
  {
    key: 'admin',
    side: 'staff',
    label: 'Admin',
    description: 'Leitung: sieht und macht alles, vom Wohnen bis zur Arbeit.',
    name: 'Simone Keller',
    role: 'BETREUUNG',
    scope: 'ALL_DOMAINS',
    isSystemAdmin: true,
  },
  {
    key: 'betreuung',
    side: 'staff',
    label: BRAND.careTeam,
    description: 'Begleitet den Alltag in den Wohnungen.',
    name: 'Lea Brunner',
    role: 'BETREUUNG',
    scope: 'OWN_DOMAIN',
  },
  {
    key: 'jobcoach',
    side: 'staff',
    label: titleOf('JOBCOACH'),
    description: `Arbeit, Ausbildung und Lebenslauf der eigenen ${BRAND.clientTermPlural}.`,
    name: 'Marco Huber',
    role: 'JOBCOACH',
    scope: 'OWN_DOMAIN',
  },
  {
    key: 'freiwilligenarbeit',
    side: 'staff',
    label: titleOf('FREIWILLIGENARBEIT'),
    description: 'Freiwilligenarbeit, Anlässe und Gemeinschaft.',
    name: 'Nina Meier',
    role: 'FREIWILLIGENARBEIT',
    scope: 'OWN_DOMAIN',
  },
  {
    key: 'liegenschaften',
    side: 'staff',
    label: titleOf('LIEGENSCHAFTEN'),
    description: 'Wohnungen, Platzierungen und Unterhalt — keine Fallführung.',
    name: 'Daniel Steiner',
    role: 'LIEGENSCHAFTEN',
    scope: 'OWN_DOMAIN',
  },
  {
    key: 'sozialarbeit',
    side: 'staff',
    label: titleOf('SOZIALARBEIT'),
    description: 'Fallführung, Verlängerungen und Bewilligungen.',
    name: 'Sabrina Frei',
    role: 'SOZIALARBEIT',
    scope: 'OWN_DOMAIN',
  },
  {
    key: 'inspektion',
    side: 'staff',
    label: 'Inspektion',
    description: 'Wohnungsabnahmen und Kontrollen.',
    name: 'Peter Gerber',
    role: 'INSPEKTION',
    scope: 'OWN_DOMAIN',
  },
  {
    key: 'tandem',
    side: 'staff',
    label: 'Tandem',
    description: 'Freiwillige Tandempartnerin einer Klientin.',
    name: 'Claudia Baumann',
    role: 'TANDEM',
    scope: 'OWN_DOMAIN',
  },
  {
    key: 'klient',
    side: 'resident',
    label: BRAND.clientTerm,
    description: 'Das Portal, wie es eine Klientin sieht.',
    name: 'Selam Tesfaye',
  },
] as const

/** Only jobs that exist here: a kind of work another role covers has no persona. */
export const DEMO_PERSONAS: readonly DemoPersona[] = ALL_PERSONAS.filter(
  ({ role }) => !role || !isStaffRole(role) || isOwnJob(role),
)

/**
 * The record code of a persona's row. Deterministic so the seed is idempotent
 * and /demo can find the row; never a way to sign in (codes are retired).
 */
export function personaCode(persona: Pick<DemoPersona, 'key' | 'side'>): string {
  const suffix = `SIM-${persona.key.toUpperCase()}`
  return persona.side === 'staff'
    ? `${BRAND.codePrefix}${suffix}`
    : `${BRAND.residentCodePrefix}${suffix}`
}

export function personaByKey(key: string): DemoPersona | undefined {
  return DEMO_PERSONAS.find((persona) => persona.key === key)
}
