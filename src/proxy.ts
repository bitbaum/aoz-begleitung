import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import {
  destinationForRoot,
  isPublicRoute,
  isShowcaseRoute,
  joinRoute,
  requiresResidentAuth,
  requiresStaffAuth,
} from '@/lib/auth/route-boundaries'
import { isAvailable } from '@/lib/config/brand'
import {
  IMPERSONATION_LABELS,
  isImpersonationExempt,
  isReadOnlyMethod,
} from '@/lib/auth/impersonation'
import { DEMO_UNLOCK_COOKIE, isUnlocked, siteIsPrivate } from '@/lib/simulation/demo-ticket'
import { sharedRequestFor } from '@/lib/auth/shared/session'

// Behind Caddy the standalone server sees its bind address (localhost:4008)
// in request.url — build redirects from the forwarded headers instead so the
// browser stays on the public domain.
function publicOrigin(request: NextRequest): string {
  const proto = request.headers.get('x-forwarded-proto') ?? 'https'
  const host =
    request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? request.nextUrl.host
  return `${proto}://${host}`
}

/** A module this operator does not run: its addresses do not exist, signed in or not. */
function notPartOfThisProduct(request: NextRequest): NextResponse {
  if (request.nextUrl.pathname.startsWith('/api/')) {
    return NextResponse.json({ success: false, error: 'Nicht gefunden' }, { status: 404 })
  }
  return NextResponse.rewrite(new URL('/_not-found', request.url), { status: 404 })
}

/**
 * Who may open what, asked once for every request. It runs on Node, so it reads
 * the session and its scope from the database.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  if (!isAvailable(pathname)) return notPartOfThisProduct(request)
  const { identities, borrowed, isNewcomer } = await sharedRequestFor(request.headers)

  // FIRST, above the public-route return: a borrowed view is read-only
  // EVERYWHERE. `/api/auth` is public so that signing in works, but `invite`
  // sits under it and creates staff accounts.
  if (borrowed && !isReadOnlyMethod(request.method) && !isImpersonationExempt(pathname)) {
    return NextResponse.json(
      { success: false, error: IMPERSONATION_LABELS.blocked },
      { status: 403 },
    )
  }

  // A client's site stays private until they agree to be shown.
  const isPrivate = siteIsPrivate()
  const isShut =
    isPrivate &&
    !identities.staff &&
    !identities.resident &&
    !isUnlocked(request.cookies.get(DEMO_UNLOCK_COOKIE)?.value)
  if (isShut && isShowcaseRoute(pathname)) {
    // A link to one job keeps its role: the password page puts it first.
    const role = pathname.match(/^\/arbeit\/([a-z]+)$/)?.[1]
    return NextResponse.redirect(new URL(role ? `/demo?rolle=${role}` : '/', publicOrigin(request)))
  }
  const joining = joinRoute(pathname)
  if (isShut && joining) {
    return NextResponse.redirect(new URL(`/demo?next=${joining}`, publicOrigin(request)))
  }

  // Registered, or signed in for the first time with Google or a mail link:
  // there is nothing to open yet, and the front page would look like a failure.
  if (isNewcomer && (pathname === '/' || pathname === '/portal')) {
    return NextResponse.redirect(new URL('/start', publicOrigin(request)))
  }

  if (isPublicRoute(pathname)) return NextResponse.next()

  if (pathname === '/') {
    const destination = destinationForRoot({
      hasValidStaffSession: identities.staff !== null,
      hasResidentSession: identities.resident !== null,
      isPrivate,
    })
    if (destination.kind !== 'staff-dashboard') {
      const target = new URL(destination.to, publicOrigin(request))
      if (destination.kind === 'redirect') return NextResponse.redirect(target)
      const response = NextResponse.rewrite(target)
      // Tells the deploy's page check (loki, page-check.mjs) that this is the
      // password page and not the site with its text gone.
      if (isPrivate) response.headers.set('X-Access-Gate', 'code')
      return response
    }
  }

  if (requiresStaffAuth(pathname) && !identities.staff) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ success: false, error: 'Nicht angemeldet' }, { status: 401 })
    }
    const loginUrl = new URL('/login', publicOrigin(request))
    loginUrl.searchParams.set('from', pathname)
    return NextResponse.redirect(loginUrl)
  }

  if (requiresResidentAuth(pathname) && !identities.resident) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ success: false, error: 'Nicht angemeldet' }, { status: 401 })
    }
    return NextResponse.redirect(new URL('/portal', publicOrigin(request)))
  }

  return NextResponse.next()
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\..*|api/health).*)'],
}
