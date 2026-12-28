/**
 * GET /api/next?path=/residents/…&was=<step id>: what to do on this page and
 * what comes after it, for the signed-in colleague. The same list as the start
 * page. @see lib/next/steps.ts
 */
import { NextResponse } from 'next/server'
import { loadMySteps } from '@/lib/next/load'
import { answerFor } from '@/lib/next/place'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const mine = await loadMySteps()
  if (!mine) return new NextResponse(null, { status: 401 })
  const params = new URL(request.url).searchParams
  return NextResponse.json(answerFor(mine, params.get('path') ?? '/', params.get('was')), {
    headers: { 'Cache-Control': 'private, no-store' },
  })
}
