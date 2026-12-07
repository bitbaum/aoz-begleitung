/**
 * Translated names for the household-task enums and templates.
 *
 * The chores section was the largest German island in the portal: every
 * heading, button, chip and template on it came from `CHORE_LABELS` and the
 * `TASK_*_LABELS` maps in `config/household-tasks.ts`, which are the staff
 * product's German. A resident reading in Tigrinya got the whole section in
 * German. The config keeps the ids, icons and colours (and the staff-side
 * labels); the words a resident reads come from here.
 *
 * Keyed by the config's id lists, so a new category without a key fails the
 * type-check here instead of rendering German.
 *
 * @see src/lib/i18n/activity-labels.ts — same rule, same shape.
 */

import type { MessageKey } from './dictionaries/de'
import type { Translator } from './index'
import type { TaskTemplate, TaskTemplateId } from '@/lib/config/household-tasks'

export const CHORE_CATEGORY_IDS = [
  'CLEANING',
  'SHOPPING',
  'MAINTENANCE',
  'COOKING',
  'TRASH',
  'OTHER',
] as const
export type ChoreCategoryId = (typeof CHORE_CATEGORY_IDS)[number]

export const CHORE_TYPE_IDS = ['ONE_TIME', 'RECURRING_SCHEDULED', 'RECURRING_AS_NEEDED'] as const
export type ChoreTypeId = (typeof CHORE_TYPE_IDS)[number]

export const CHORE_PRIORITY_IDS = ['LOW', 'NORMAL', 'HIGH', 'URGENT'] as const
export type ChorePriorityId = (typeof CHORE_PRIORITY_IDS)[number]

const CATEGORY_KEYS: Record<ChoreCategoryId, MessageKey> = {
  CLEANING: 'chores.category.CLEANING',
  SHOPPING: 'chores.category.SHOPPING',
  MAINTENANCE: 'chores.category.MAINTENANCE',
  COOKING: 'chores.category.COOKING',
  TRASH: 'chores.category.TRASH',
  OTHER: 'chores.category.OTHER',
}

const TYPE_KEYS: Record<ChoreTypeId, { label: MessageKey; description: MessageKey }> = {
  ONE_TIME: { label: 'chores.type.ONE_TIME', description: 'chores.typeDesc.ONE_TIME' },
  RECURRING_SCHEDULED: {
    label: 'chores.type.RECURRING_SCHEDULED',
    description: 'chores.typeDesc.RECURRING_SCHEDULED',
  },
  RECURRING_AS_NEEDED: {
    label: 'chores.type.RECURRING_AS_NEEDED',
    description: 'chores.typeDesc.RECURRING_AS_NEEDED',
  },
}

const PRIORITY_KEYS: Record<ChorePriorityId, MessageKey> = {
  LOW: 'chores.priority.LOW',
  NORMAL: 'chores.priority.NORMAL',
  HIGH: 'chores.priority.HIGH',
  URGENT: 'chores.priority.URGENT',
}

const STATUS_KEYS: Record<string, MessageKey> = {
  IDLE: 'chores.status.IDLE',
  NEEDS_ATTENTION: 'chores.status.NEEDS_ATTENTION',
  REQUESTED: 'chores.status.REQUESTED',
  IN_PROGRESS: 'chores.status.IN_PROGRESS',
}

const REQUEST_STATUS_KEYS: Record<string, MessageKey> = {
  PENDING: 'chores.requestStatus.PENDING',
  ACCEPTED: 'chores.requestStatus.ACCEPTED',
  DECLINED: 'chores.requestStatus.DECLINED',
  COMPLETED: 'chores.requestStatus.COMPLETED',
}

const TEMPLATE_KEYS: Record<
  TaskTemplateId,
  { title: MessageKey; checklist: MessageKey; instructions?: MessageKey }
> = {
  bathroom: { title: 'chores.template.bathroom', checklist: 'chores.template.bathroomChecklist' },
  kitchen: { title: 'chores.template.kitchen', checklist: 'chores.template.kitchenChecklist' },
  toiletPaper: {
    title: 'chores.template.toiletPaper',
    checklist: 'chores.template.toiletPaperChecklist',
  },
  trash: {
    title: 'chores.template.trash',
    checklist: 'chores.template.trashChecklist',
    instructions: 'chores.template.trashInstructions',
  },
  floor: { title: 'chores.template.floor', checklist: 'chores.template.floorChecklist' },
  recycling: {
    title: 'chores.template.recycling',
    checklist: 'chores.template.recyclingChecklist',
  },
}

/** Example checklist for the textarea, one item per line. */
export function choreChecklistPlaceholder(t: Translator): string {
  return t('chores.formChecklistPlaceholder')
    .split(';')
    .map((line) => line.trim())
    .join('\n')
}

/** Unknown ids (a row older than the config) show the raw id rather than German. */
function lookup(t: Translator, keys: Record<string, MessageKey>, id: string): string {
  const key = keys[id]
  return key ? t(key) : id
}

export function choreCategoryLabel(t: Translator, id: string): string {
  return lookup(t, CATEGORY_KEYS, id)
}

export function choreTypeLabel(t: Translator, id: string): string {
  const keys = TYPE_KEYS[id as ChoreTypeId]
  return keys ? t(keys.label) : id
}

export function choreTypeDescription(t: Translator, id: ChoreTypeId): string {
  return t(TYPE_KEYS[id].description)
}

export function chorePriorityLabel(t: Translator, id: string): string {
  return lookup(t, PRIORITY_KEYS, id)
}

export function choreStatusLabel(t: Translator, id: string): string {
  return lookup(t, STATUS_KEYS, id)
}

export function choreRequestStatusLabel(t: Translator, id: string): string {
  return lookup(t, REQUEST_STATUS_KEYS, id)
}

/**
 * A template in the reader's language.
 *
 * What it pre-fills becomes the task's stored text, shared with the whole
 * flat — so it is written in the language of the person who created it, like
 * anything else they type. The checklist is one dictionary string with the
 * items separated by «;», because a translator reads it as one list (and a
 * dictionary string may not carry a line break — `script.test.ts`).
 */
export function translatedTemplate(t: Translator, template: TaskTemplate): TaskTemplate {
  const keys = TEMPLATE_KEYS[template.id]
  return {
    ...template,
    title: t(keys.title),
    checklist: t(keys.checklist)
      .split(';')
      .map((line) => line.trim())
      .filter(Boolean),
    instructions: keys.instructions ? t(keys.instructions) : undefined,
    scheduleHuman: template.scheduleHuman ? t('chores.scheduleWeekly') : undefined,
  }
}
