/**
 * Types for the compatibility scoring system
 */

import type {
  AgeRange,
  Gender,
  FamilyStatus,
  SleepSchedule,
  SocialStyle,
  SmokingStatus,
  MobilityNeed,
  RoomSharingStatus,
  SupportLevel,
  RecyclingKnowledge,
  ConflictStyle,
} from '@/lib/db'
import type { CleanlinessProfile } from './cleanliness'

export type {
  AgeRange,
  Gender,
  FamilyStatus,
  SleepSchedule,
  SocialStyle,
  SmokingStatus,
  MobilityNeed,
  RoomSharingStatus,
  SupportLevel,
  RecyclingKnowledge,
  ConflictStyle,
}

/**
 * A resident as the matcher sees them. Every fact may be `null` — "noch nicht
 * bekannt" — and the matcher treats null as UNKNOWN: neither penalty nor
 * reward. @see lib/compatibility/scoring.ts
 */
export interface ResidentProfile {
  id: string
  code: string

  // Demographics
  ageRange: AgeRange | null
  gender: Gender | null
  familyStatus: FamilyStatus | null

  // Lifestyle
  sleepSchedule: SleepSchedule | null
  noiseTolerance: number | null // 1-5
  guestTolerance: number | null // 1-5
  // Three separate cleanliness dimensions — see lib/compatibility/cleanliness.ts
  cleanlinessPractice: number | null // 1-5: what this person keeps themselves
  cleanlinessExpectation: number | null // 1-5: what they expect from others
  chaosTolerance: number | null // 1-5: how much mess they can live with

  // Social
  socialStyle: SocialStyle | null
  /** Empty = not recorded (unknown), never "speaks nothing". */
  languages: string[]
  conflictStyle: ConflictStyle | null

  // Practical
  smokingStatus: SmokingStatus | null
  dietaryNeeds: string[]
  mobilityNeeds: MobilityNeed | null
  medicalEquipment: boolean | null

  // Preferences
  petTolerance: boolean | null
  sharedBathroom: boolean | null
  sharedKitchen: boolean | null
  privacyNeed: number | null // 1-5

  // Household
  choresContribution: number | null // 1-5
  recyclingKnowledge: RecyclingKnowledge | null

  // Health/Support needs (functional, not diagnostic)
  roomSharingStatus: RoomSharingStatus | null
  hasNightDisturbances: boolean | null
  needsQuietEnvironment: boolean | null
  hasSleepEquipment: boolean | null
  supportLevel: SupportLevel
}

// Types imported from @/lib/db above (SSOT: src/lib/db/schema.ts)

export interface CompatibilityScore {
  /** 0-100, or null when not one compared fact is known for both people. */
  overall: number | null
  lifestyle: number | null
  social: number | null
  practical: number | null
  risk: number // Lower is better; only known facts raise it
  /** How many of the compared factors were known for BOTH people. */
  known: number
  total: number
  /** Names of the factors left out because one side is "noch nicht bekannt". */
  unknownFactors: string[]

  strengths: string[]
  concerns: string[]
  recommendations: string[]
  predictions?: string[] // Predicted conflict types and timeframes
}

export interface CompatibilityWeights {
  lifestyle: number // Default 35
  social: number // Default 25
  practical: number // Default 20
  risk: number // Default 20
}

export interface DimensionResult {
  /** null when no factor of this dimension is known for both people. */
  score: number | null
  factors: FactorResult[]
}

export interface FactorResult {
  name: string
  score: number
  weight: number
  note?: string
  /** One side is "noch nicht bekannt": excluded from every average. */
  unknown?: boolean
}

/**
 * Aggregate profile of an apartment based on current residents
 */
export interface ApartmentProfile {
  unitId: string
  currentResidentCount: number
  isEmpty: boolean

  // Numeric attributes (averages)
  avgNoiseTolerance: number | null
  avgCleanlinessLevel: number | null
  /**
   * Individual cleanliness profiles of current residents. Cleanliness fit is
   * directional and pairwise (see lib/compatibility/cleanliness.ts), so an
   * average is not enough: averaging hides the single incompatible pairing
   * that generates the incidents.
   */
  cleanlinessProfiles: CleanlinessProfile[]
  avgPrivacyNeed: number | null
  avgChoresContribution: number | null

  // Enum attributes (dominant/distribution)
  dominantSleepSchedule: SleepSchedule | null
  sleepScheduleDistribution: Record<SleepSchedule, number>
  dominantSocialStyle: SocialStyle | null
  dominantSmokingStatus: SmokingStatus | null

  // Multi-value attributes
  commonLanguages: string[]

  // Boolean attributes (percentages)
  percentNeedsQuiet: number
  percentHasNightDisturbances: number
}

/**
 * Compatibility of new resident with apartment aggregate profile
 */
export interface ApartmentCompatibility {
  apartmentProfile: ApartmentProfile
  fitScore: number // 0-100
  conflicts: ApartmentConflict[]
  strengths: string[]
  warnings: string[]
  /** Comparisons where both the person and the flat were known. */
  knownFactors: number
  totalFactors: number
  /** Labels of the comparisons left out as "unbekannt". */
  unknownFactors: string[]
}

export interface ApartmentConflict {
  attribute: string
  severity: 'BLOCKING' | 'HIGH' | 'MEDIUM' | 'LOW'
  message: string
  residentValue: number | string
  apartmentAverage: number | string
}
