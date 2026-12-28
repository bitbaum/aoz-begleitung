import type { Step } from './steps'

/** What /api/next answers: the work on this page, and the work after it. */
export interface NextAnswer {
  /** Something due on the page somebody is looking at. */
  here: Step | null
  /** The first step elsewhere. */
  next: Step | null
  /** Whether the step this page showed before is finished. */
  done: boolean
  /** How many steps are due in all. */
  count: number
}

const pathOf = (href: string) => href.split(/[?#]/)[0]

/** The person whose page this is, wherever it hangs. */
export const personOf = (path: string) =>
  /^\/(?:residents|messages)\/([^/]+)/.exec(path)?.[1] ?? null

/**
 * Which step belongs to the page: one that is done there, otherwise one about
 * the person it shows. The list is already in order, so the first one counts.
 */
export function answerFor(
  { due, later }: { due: readonly Step[]; later: readonly Step[] },
  path: string,
  was: string | null,
): NextAnswer {
  const person = personOf(path)
  const here =
    due.find((step) => pathOf(step.href) === path) ??
    (person ? due.find((step) => step.residentId === person) : undefined) ??
    null
  return {
    here,
    next: due.find((step) => step !== here) ?? null,
    done: was !== null && ![...due, ...later].some((step) => step.id === was),
    count: due.length,
  }
}
