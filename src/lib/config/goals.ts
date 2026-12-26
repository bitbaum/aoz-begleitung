/**
 * What a client wants to achieve, in their own choice. SSOT.
 *
 * The client picks; the team sees it and one person says "I will help with
 * this". `seat` is whose subject it is. A goal is a wish, never a duty and
 * never an assessment: it feeds no matching, no ranking and no statistic.
 */
import {
  Briefcase,
  FileCheck2,
  GraduationCap,
  HandHeart,
  HousePlus,
  Languages,
  Users,
  type LucideIcon,
} from 'lucide-react'
import type { MessageKey } from '@/lib/i18n/dictionaries/de'
import type { CareRoleId } from './care'

export const GOAL_IDS = [
  'GERMAN',
  'WORK',
  'TRAINING',
  'OWN_HOME',
  'PAPERS',
  'PEOPLE',
  'HELPING',
] as const
export type GoalId = (typeof GOAL_IDS)[number]

export interface GoalDef {
  labelKey: MessageKey
  icon: LucideIcon
  seat: CareRoleId
}

export const GOALS: Record<GoalId, GoalDef> = {
  GERMAN: { labelKey: 'goals.GERMAN', icon: Languages, seat: 'JOB' },
  WORK: { labelKey: 'goals.WORK', icon: Briefcase, seat: 'JOB' },
  TRAINING: { labelKey: 'goals.TRAINING', icon: GraduationCap, seat: 'JOB' },
  OWN_HOME: { labelKey: 'goals.OWN_HOME', icon: HousePlus, seat: 'HOUSING' },
  PAPERS: { labelKey: 'goals.PAPERS', icon: FileCheck2, seat: 'SOCIAL' },
  PEOPLE: { labelKey: 'goals.PEOPLE', icon: Users, seat: 'VOLUNTEERING' },
  HELPING: { labelKey: 'goals.HELPING', icon: HandHeart, seat: 'VOLUNTEERING' },
}

export function isGoalId(raw: unknown): raw is GoalId {
  return (GOAL_IDS as readonly unknown[]).includes(raw)
}

/** The goals that are this seat's subject. */
export function goalsOfSeat(seat: CareRoleId): GoalId[] {
  return GOAL_IDS.filter((id) => GOALS[id].seat === seat)
}
