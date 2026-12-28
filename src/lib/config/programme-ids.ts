/** Every programme the product has a name for, in eleven languages. */
export const ALL_PROGRAMMES = [
  'GEP',
  'POTENZIALABKLAERUNG',
  'GASTROKURS',
  'BROCKITO',
  'ZUERI_ROLLT',
  'VELOPLUS_ACADEMY',
  'HANDWERKSTATT',
  'PFLEGEKURS_SRK',
  'REINIGUNGSKURS',
  'IAZH',
  'OTHER',
] as const
export type ProgrammeId = (typeof ALL_PROGRAMMES)[number]
