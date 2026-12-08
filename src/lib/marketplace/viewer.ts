/**
 * The portal reader as the marketplace visibility rule needs them: who, which
 * flat, which building, which world. `getPortalAuth` carries only the ids, so
 * the caller authenticates and the two extra facts are read here, once per request. Shared by the actions
 * and the photo routes, so both judge with the same facts.
 */
import { eq } from 'drizzle-orm'
import { db, housingUnit, resident } from '@/lib/db'
import type { PortalAuthResult } from '@/lib/portal-auth'
import type { MarketplaceViewer } from './visibility'

export async function loadMarketplaceViewer(auth: PortalAuthResult): Promise<MarketplaceViewer> {
  const [me, unit] = await Promise.all([
    db.query.resident.findFirst({
      where: eq(resident.id, auth.resident.id),
      columns: { isSimulated: true },
    }),
    db.query.housingUnit.findFirst({
      where: eq(housingUnit.id, auth.placement.housingUnitId),
      columns: { buildingCode: true },
    }),
  ])
  return {
    residentId: auth.resident.id,
    housingUnitId: auth.placement.housingUnitId,
    buildingCode: unit?.buildingCode ?? null,
    isSimulated: me?.isSimulated === true,
  }
}
