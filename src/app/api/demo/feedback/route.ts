/**
 * POST /api/demo/feedback — the one answer at the end of a walkthrough, for
 * whoever sells the product (back office → Kundschaft). Only behind the demo
 * password, limited like the demo's other doors, and without a name, an
 * address or a session: the visitor was told so.
 */
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { db, growthEvent } from '@/lib/db'
import { mayOpenDemo } from '@/lib/simulation/demo-access'
import { allowDemoFeedback } from '@/lib/simulation/demo-limit'
import { demoEnabled } from '@/lib/simulation/demo-ticket'
import { DEMO_ANSWER_KIND, DEMO_ANSWERS, DEMO_SUBJECT } from '@/lib/simulation/demo-answers'
import { GUIDES } from '@/lib/simulation/guides'

const answerSchema = z.object({
  role: z.string().refine((role) => Object.hasOwn(GUIDES, role)),
  answer: z.enum(DEMO_ANSWERS),
  text: z.string().trim().max(1000),
})

const status = (code: number) => new NextResponse(null, { status: code })

export async function POST(request: Request) {
  if (!demoEnabled() || !(await mayOpenDemo())) return status(404)
  if (!allowDemoFeedback(request)) return status(429)
  const parsed = answerSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return status(400)
  await db
    .insert(growthEvent)
    .values({ prospectId: DEMO_SUBJECT, kind: DEMO_ANSWER_KIND, data: parsed.data })
  return status(204)
}
