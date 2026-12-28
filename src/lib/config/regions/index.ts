import { BRAND } from '../brand'
import { schweiz } from './schweiz'
import type { Region } from './types'
import { zuerich } from './zuerich'

/** Every region the product knows. A new one is one file and one line here. */
export const REGIONS = { zuerich, schweiz } as const satisfies Record<string, Region>
export type RegionId = keyof typeof REGIONS

/** The region this deployment works in. */
export const REGION: Region = REGIONS[BRAND.region]

export type { Region } from './types'
