/**
 * GET /api/choices?set=people:in-care&q=…  who or what a search field finds
 * GET /api/choices?home=<id>&spots=beds    the beds of one home (or rooms too, or free ones)
 *
 * For staff who may see the people or homes anyway. @see lib/choices/load.ts
 */
import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { hasPermission } from '@/lib/auth/role-policy'
import { findChoices, spotsOf } from '@/lib/choices/load'
import { isChoiceSet, isSpotSet } from '@/lib/choices/types'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const staff = await getCurrentUser()
  if (!staff) return new NextResponse(null, { status: 401 })
  const params = new URL(request.url).searchParams
  const home = params.get('home')
  const set = params.get('set')
  const spots = params.get('spots')

  // An event is held in a home, by colleagues who do not manage homes.
  const mayPickHomes = hasPermission(staff, 'housing:read') || hasPermission(staff, 'events:write')
  const allowed = set?.startsWith('people:') ? hasPermission(staff, 'residents:read') : mayPickHomes
  if (!allowed) return new NextResponse(null, { status: 403 })

  const answer = home
    ? isSpotSet(spots)
      ? await spotsOf(staff, home, spots)
      : null
    : isChoiceSet(set)
      ? await findChoices(staff, set, (params.get('q') ?? '').slice(0, 100))
      : null
  if (!answer) return new NextResponse(null, { status: 400 })
  return NextResponse.json(answer, { headers: { 'Cache-Control': 'private, no-store' } })
}
