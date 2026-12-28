/**
 * Who does which work here.
 *
 * Every organisation that accompanies people has the same kinds of work: the
 * everyday, casework, work and training, volunteering, the buildings. What
 * differs is what a job is called and how many of them one person does. The
 * kinds are `StaffRole` and never change; the names and the division are the
 * operator's (`Operator.desks`).
 *
 * A kind of work nobody holds as their own job is covered by another role,
 * which then has its permissions, its seats and its part of the day. Nothing
 * else in the product asks how an organisation is divided.
 */
import type { StaffRole } from '@/lib/auth/role-policy'
import { BRAND } from './brand'
import type { Desk, Operator } from './operators/types'

export const DESKS = [
  'BETREUUNG',
  'SOZIALARBEIT',
  'JOBCOACH',
  'FREIWILLIGENARBEIT',
  'LIEGENSCHAFTEN',
] as const satisfies readonly Desk[]

const isDesk = (role: string): role is Desk => (DESKS as readonly string[]).includes(role)

/** The questions about one operator's division of work. */
export function divisionOf(operator: Pick<Operator, 'desks' | 'careTeam'>) {
  const entry = (desk: Desk) => (desk === 'BETREUUNG' ? null : operator.desks[desk])

  /** The role that does this work: its own, or the one covering it. */
  const holderOf = <R extends StaffRole>(role: R): R | Desk => {
    const own = isDesk(role) ? entry(role) : null
    return own && 'coveredBy' in own ? own.coveredBy : role
  }
  /** Is it a job of its own here, one somebody can be invited to? */
  const isOwnJob = (role: StaffRole): boolean => holderOf(role) === role
  /** Everything this role does: its own work first, then what it covers. */
  const worksAs = (role: StaffRole): readonly StaffRole[] => [
    role,
    ...DESKS.filter((desk) => desk !== role && holderOf(desk) === role),
  ]
  /** What the person doing this work is called. */
  const titleOf = (desk: Desk): string => {
    const holder = entry(holderOf(desk) as Desk)
    return holder && 'title' in holder ? holder.title : operator.careTeam
  }
  /** What the work itself is called, whoever does it. */
  const workOf = (desk: Desk): string => entry(desk)?.work ?? operator.careTeam

  return { holderOf, isOwnJob, worksAs, titleOf, workOf }
}

export const { holderOf, isOwnJob, worksAs, titleOf, workOf } = divisionOf(BRAND)

/** The jobs behind several kinds of work, each once: «Betreuung, Sozialarbeit». */
export const titlesOf = (desks: readonly Desk[]): string =>
  [...new Set(desks.map(titleOf))].join(', ')
