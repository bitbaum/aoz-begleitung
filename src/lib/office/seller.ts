import type { AuthUser } from '@/lib/auth'
import { hasPermission } from '@/lib/auth/role-policy'
import { BRAND } from '@/lib/config/brand'
import { accountEmailFor } from '@/lib/notifications/recipients'

/**
 * Whoever SELLS this product, as opposed to whoever runs it for their
 * organisation. The seller's prospects, letters and investor pages must never
 * be on an administrator's screen at the customer.
 *
 * `OWNER_EMAILS` names the seller by confirmed address. Without it, only an
 * installation whose organisation has not agreed yet (`privateFront`) has a
 * seller: until then its administrators are the seller's own people. A demo
 * persona never is one: the customer walks through the demo.
 */
export async function isSeller(viewer: AuthUser): Promise<boolean> {
  if (viewer.isSimulated || !hasPermission(viewer, 'system:configure')) return false
  const owners = (process.env.OWNER_EMAILS ?? '')
    .split(',')
    .map((address) => address.trim().toLowerCase())
    .filter(Boolean)
  if (owners.length === 0) return BRAND.features.privateFront
  const own = await accountEmailFor({ kind: 'staff', id: viewer.id })
  return own !== null && owners.includes(own)
}
