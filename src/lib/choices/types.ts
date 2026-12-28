/**
 * What a form offers when somebody has to choose a person or a home.
 *
 * Up to CHOICE_LIMIT there is a plain list. Beyond it a list helps nobody, and
 * loading it made one form weigh 28 MB in an organisation of 100,000 people:
 * then the field is searched, and only what was found is loaded.
 */
export const CHOICE_LIMIT = 200
/** How many a search shows; more means: type more. */
export const FOUND_LIMIT = 20

export const PEOPLE_CHOICES = ['people:in-care', 'people:not-left'] as const
export const HOME_CHOICES = ['homes:open', 'homes:lived-in', 'homes:free', 'homes:all'] as const
export type ChoiceSet = (typeof PEOPLE_CHOICES)[number] | (typeof HOME_CHOICES)[number]

export function isChoiceSet(value: unknown): value is ChoiceSet {
  return ([...PEOPLE_CHOICES, ...HOME_CHOICES] as unknown[]).includes(value)
}

/** What of a home is offered: its beds, whole rooms too, or only what is free. */
export const SPOT_SETS = ['beds', 'rooms-and-beds', 'free'] as const
export type SpotSet = (typeof SPOT_SETS)[number]

export function isSpotSet(value: unknown): value is SpotSet {
  return (SPOT_SETS as readonly unknown[]).includes(value)
}

export interface Choice {
  id: string
  label: string
}

export interface Choices {
  set: ChoiceSet
  /** Everything, or with `searched` only what is already chosen. */
  options: Choice[]
  searched: boolean
}
