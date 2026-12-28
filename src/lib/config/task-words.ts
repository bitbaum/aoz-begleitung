import type { OpportunityKindId } from './opportunities'
import type { TaskMix, TaskMixTaskId } from './task-mix'

/**
 * Which work a job title names. Beginnings of words, in the languages jobs are
 * advertised in here. A title that names nothing known stays unknown: the coach
 * sees it, but nobody is told that it suits them.
 */
export const TASK_WORDS: Record<TaskMixTaskId, readonly string[]> = {
  COMPANIONSHIP: ['betreu', 'begleit', 'aktivierung', 'accompagn', 'animat', 'companion'],
  PERSONAL_CARE: ['pflege', 'spitex', 'gesundheit', 'soin', 'soignant', 'nurs', 'caregiver'],
  FOOD_SERVICE: ['service', 'servicemitarb', 'kellner', 'buffet', 'gastro', 'serveu', 'waiter'],
  KITCHEN: ['küche', 'koch', 'köch', 'casserol', 'cuisin', 'kitchen', 'cook', 'chef de partie'],
  CLEANING: ['reinig', 'hauswirtschaft', 'housekeep', 'lingerie', 'wäscherei', 'nettoy', 'clean'],
  CUSTOMER_CONTACT: ['verkauf', 'verkäuf', 'detailhandel', 'kasse', 'empfang', 'vendeu', 'sales'],
  OFFICE: ['sachbearb', 'administrat', 'sekretar', 'büro', 'kaufm', 'buchhalt', 'secrét', 'office'],
  IT: ['informatik', 'software', 'applikation', 'ict', 'it-', 'developer', 'entwickler', 'system'],
  MANUAL_WORK: [
    'lager',
    'logist',
    'magazin',
    'montage',
    'monteur',
    'mechanik',
    'maler',
    'maurer',
    'schreiner',
    'elektr',
    'sanitär',
    'hauswart',
    'betriebsunterhalt',
    'produktion',
    'chauffeur',
    'warehouse',
    'ouvri',
  ],
  OUTDOOR: ['gärtner', 'garten', 'landschaft', 'forst', 'strassenreinig', 'grünfl', 'jardin'],
}

const KIND_WORDS: readonly [OpportunityKindId, readonly string[]][] = [
  ['APPRENTICESHIP', ['lehrstelle', 'lehre ', 'apprenti', 'lernende']],
  ['INTERNSHIP', ['prakti', 'stage', 'intern ', 'internship', 'unterassisten']],
]

/** Does one of the words of `title` begin with (or a compound contain) it? */
const names = (title: string, words: readonly string[]) => {
  const text = `${title.toLowerCase()} `
  return words.some((word) =>
    word.length >= 5 ? text.includes(word) : new RegExp(`(^|[^\\p{L}])${word}`, 'u').test(text),
  )
}

export function taskMixOfTitle(title: string): TaskMix {
  return Object.fromEntries(
    Object.entries(TASK_WORDS)
      .filter(([, words]) => names(title, words))
      .map(([task]) => [task, 'MAIN']),
  )
}

export function kindOfTitle(title: string): OpportunityKindId {
  return KIND_WORDS.find(([, words]) => names(title, words))?.[0] ?? 'EMPLOYMENT'
}
