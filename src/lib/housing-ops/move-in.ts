/**
 * Move-in checklist rules — pure. The list is config; the ticks are rows.
 */

import {
  MOVE_IN_ITEMS,
  MOVE_IN_WINDOW_DAYS,
  type MoveInItem,
  type MoveInItemId,
} from '@/lib/config/move-in'

export interface ChecklistTick {
  placementId: string
  item: string
  doneAt: Date
}

export interface ChecklistEntry extends MoveInItem {
  doneAt: Date | null
}

/** Every configured item for one placement, with its tick if there is one. */
export function checklistFor(
  placementId: string,
  ticks: readonly ChecklistTick[],
  items: readonly MoveInItem[] = MOVE_IN_ITEMS,
): ChecklistEntry[] {
  const done = new Map<string, Date>()
  for (const tick of ticks) {
    if (tick.placementId === placementId) done.set(tick.item, tick.doneAt)
  }
  return items.map((item) => ({ ...item, doneAt: done.get(item.id) ?? null }))
}

/** Whether a placement is new enough to carry a checklist. */
export function hasMoveInChecklist(
  placement: { status: string; startDate: Date },
  now: Date,
  windowDays: number = MOVE_IN_WINDOW_DAYS,
): boolean {
  if (placement.status !== 'ACTIVE') return false
  const age = now.getTime() - placement.startDate.getTime()
  return age >= 0 && age <= windowDays * 86_400_000
}

export interface ChecklistProgress {
  done: number
  total: number
  complete: boolean
}

export function progressOf(entries: readonly ChecklistEntry[]): ChecklistProgress {
  const done = entries.filter((entry) => entry.doneAt !== null).length
  return { done, total: entries.length, complete: done === entries.length }
}

/** The newcomer's own part, in config order. */
export function residentPart(entries: readonly ChecklistEntry[]): ChecklistEntry[] {
  return entries.filter((entry) => entry.residentSees)
}

export type { MoveInItemId }
