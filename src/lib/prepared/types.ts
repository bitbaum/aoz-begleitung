import type { Mail } from './mails'
import type { ClientMessage } from './messages'
import type { PlaceSuggestion } from './places'

/**
 * Work that is ready before anybody opens it. The colleague reads, changes
 * what they like and says yes; without that yes nothing leaves the product.
 */
export type Prepared =
  | ({
      kind: 'message'
      /** The step this belongs to; the server prepares it again from this. */
      stepId: string
      to: string
      /** What the client wrote, when this is an answer. */
      asked: string[]
      /** What pressing «Senden» does besides sending. */
      also: string | null
      /** Whether AI may reword it here. @see lib/ai/drafts.ts */
      ai: boolean
    } & ClientMessage)
  | ({
      kind: 'mail'
      stepId: string
      toName: string
      /** The client it is about. */
      about: string
      to: string | null
      cvHref: string | null
      /** The button for «it is out», and what the product does then. */
      sentLabel: string
      ai: boolean
    } & Mail)
  | {
      kind: 'places'
      stepId: string
      residentId: string
      to: string
      places: PlaceSuggestion[]
    }

/** The kinds of step something can be prepared for, by the start of their id. */
const PREPARED_STEPS = [
  'request',
  'clientMoves',
  'quiet',
  'caseload',
  'goals',
  'checkIn',
  'followUp',
  'renewal',
  'repair',
  'message',
] as const
export type PreparedStep = (typeof PREPARED_STEPS)[number]

/** One application is on the list under several names, depending on its reason. */
const APPLICATION_STEPS: readonly PreparedStep[] = ['request', 'clientMoves', 'quiet']

/** Every step id the same piece of work can have. */
export function sameWork(stepId: string): string[] {
  const step = preparedStep(stepId)
  return step && APPLICATION_STEPS.includes(step.kind)
    ? APPLICATION_STEPS.map((kind) => `${kind}:${step.subject}`)
    : [stepId]
}

export function preparedStep(stepId: string): { kind: PreparedStep; subject: string } | null {
  const [head, ...rest] = stepId.split(':')
  const kind = PREPARED_STEPS.find((known) => known === head)
  return kind && rest.length > 0 ? { kind, subject: rest.at(kind === 'caseload' ? 1 : 0)! } : null
}
