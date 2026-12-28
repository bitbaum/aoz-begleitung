/**
 * GET /api/next?path=/residents/…&was=<step id>: what to do on this page and
 * what comes after it, for the signed-in colleague. The same list as the start
 * page. @see lib/next/steps.ts
 */
import { NextResponse } from 'next/server'
import { loadMySteps } from '@/lib/next/load'
import { answerFor, personOf } from '@/lib/next/place'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const path = params.get('path') ?? '/'
  const mine = await loadMySteps(personOf(path))
  if (!mine) return new NextResponse(null, { status: 401 })
  return NextResponse.json(answerFor(mine, path, params.get('was')), {
    headers: { 'Cache-Control': 'private, no-store' },
  })
}
