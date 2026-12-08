/**
 * POST /api/notifications/unsubscribe?t=… — leave one list of personal mail.
 *
 * Two callers: a mail client's one-click button (RFC 8058: a POST with
 * `List-Unsubscribe=One-Click`, answered without a page, login or
 * confirmation), and the /abmelden page's own form (`confirm=1`), which is
 * sent back to the page. The signed token names the person and list; nothing
 * else is trusted. Public and rate-limited (last X-Forwarded-For hop).
 */
import { NextResponse } from 'next/server'
import { MemoryStore, slidingWindow } from 'limitkit'
import { getAppUrl } from '@/lib/config/app-url'
import { getClientIp } from '@/lib/auth/rate-limit'
import { optOut } from '@/lib/notifications/deliver'
import { readUnsubscribeToken } from '@/lib/notifications/unsubscribe'

const limiter = slidingWindow({ limit: 30, windowMs: 15 * 60 * 1000 }, new MemoryStore())

export async function POST(request: Request) {
  if (!limiter.check(getClientIp(request)).allowed) {
    return NextResponse.json({ success: false }, { status: 429 })
  }
  const url = new URL(request.url)
  const form = await request.formData().catch(() => null)
  const token = url.searchParams.get('t') ?? String(form?.get('t') ?? '')
  const fromPage = form?.get('confirm') === '1'
  const named = readUnsubscribeToken(token)
  if (named) await optOut(named.subscriber, named.list)
  if (fromPage) {
    const query = named ? '?done=1' : `?t=${encodeURIComponent(token)}`
    return NextResponse.redirect(new URL(`/abmelden${query}`, getAppUrl()), 303)
  }
  return NextResponse.json({ success: Boolean(named) }, { status: named ? 200 : 400 })
}
