import { STAFF_LANGUAGE } from '@/lib/config/staff-language'
import { LANDING_ROUTE, joinRoute } from '@/lib/auth/route-boundaries'
import { BRAND } from '@/lib/config/brand'
import type { Metadata } from 'next'
import { connection } from 'next/server'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { and, eq, inArray } from 'drizzle-orm'
import { ChevronRight, Play } from 'lucide-react'
import { AuthShell } from '@/components/auth/AuthShell'
import { Button } from '@/components/ui/Button'
import { getOwnSessionId } from '@/lib/auth/shared/session'
import { db, resident, user } from '@/lib/db'
import { createTranslator } from '@/lib/i18n'
import {
  DEMO_PERSONAS,
  personaByKey,
  personaCode,
  type DemoPersona,
} from '@/lib/simulation/personas'
import { mayOpenDemo } from '@/lib/simulation/demo-access'
import { demoEnabled, siteIsPrivate } from '@/lib/simulation/demo-ticket'
import { workPath, workRoles } from '@/lib/simulation/work-pages'

export const metadata: Metadata = {
  title: { absolute: BRAND.productName },
  robots: { index: false, follow: false },
}

type Props = { searchParams: Promise<{ error?: string; next?: string; rolle?: string }> }

/** The personas whose simulated row exists — the seed decides, not this list. */
async function seededPersonas(): Promise<DemoPersona[]> {
  const staffCodes = DEMO_PERSONAS.filter((p) => p.side === 'staff').map(personaCode)
  const clientCodes = DEMO_PERSONAS.filter((p) => p.side === 'resident').map(personaCode)
  const [staff, clients] = await Promise.all([
    db.query.user.findMany({
      where: and(inArray(user.code, staffCodes), eq(user.isSimulated, true), eq(user.active, true)),
      columns: { code: true },
    }),
    db.query.resident.findMany({
      where: and(inArray(resident.code, clientCodes), eq(resident.isSimulated, true)),
      columns: { code: true },
    }),
  ])
  const present = new Set([...staff, ...clients].map((row) => row.code))
  return DEMO_PERSONAS.filter((persona) => present.has(personaCode(persona)))
}

/**
 * /demo — see exactly what each role sees, in the simulated world. While the
 * site is private (`siteIsPrivate`) it is also what the bare address shows a
 * stranger: one link and one password are all an organisation needs.
 * A colleague who may
 * open the back office walks in; anyone else needs the ONE access code from the
 * box env (DEMO_ACCESS_CODE), without which this page does not exist. Each persona
 * is a simulated person holding the normal permissions of its role, so a
 * Jobcoach persona sees no housing. Nothing on /login links here: real people never get a persona door.
 */
export default async function DemoPage({ searchParams }: Props) {
  await connection()
  if (!demoEnabled()) notFound()
  const t = createTranslator(STAFF_LANGUAGE)
  const { error, next: asked, rolle } = await searchParams
  // A link to one role (`/demo?rolle=jobcoach`): that role comes first.
  const wanted = rolle ? personaByKey(rolle)?.key : undefined
  const next = joinRoute(asked)
  const unlocked = await mayOpenDemo()
  const errorText =
    error === 'rate'
      ? t('demo.rateLimited')
      : error === 'code'
        ? t('demo.wrongCode')
        : error === 'persona'
          ? t('demo.noPersonas')
          : null

  if (!unlocked) {
    return (
      <AuthShell
        title={t('demo.title')}
        subtitle={t('demo.intro')}
        showAudienceHint={false}
        isHome={siteIsPrivate()}
      >
        {errorText && (
          <div className="alert-error mb-4" role="alert">
            {errorText}
          </div>
        )}
        <form action="/api/demo/unlock" method="POST" className="flex flex-col gap-4">
          {next && <input type="hidden" name="next" value={next} />}
          {wanted && <input type="hidden" name="rolle" value={wanted} />}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="demo-code" className="label">
              {t('demo.accessCode')}
            </label>
            <input
              id="demo-code"
              name="code"
              type="password"
              autoComplete="off"
              autoFocus
              required
              className="input"
            />
          </div>
          <Button type="submit" className="w-full">
            {t('demo.unlock')}
          </Button>
        </form>
        <Link href="/login" className="btn-ghost mt-4 w-full">
          {t('demo.withAccount')}
        </Link>
      </AuthShell>
    )
  }

  const [personas, ownSession] = await Promise.all([seededPersonas(), getOwnSessionId()])
  const hasOwnAccount = ownSession !== null
  const first = personas.find((persona) => persona.key === wanted)
  const work = workRoles().find(({ key }) => key === first?.key)
  const rest = personas.filter((persona) => persona !== first)
  const client = rest.find((persona) => persona.side === 'resident')
  const team = rest.filter((persona) => persona.side === 'staff')
  return (
    <AuthShell
      title={t('demo.title')}
      subtitle={t('demo.simulatedNote')}
      showAudienceHint={false}
      isHome={siteIsPrivate()}
    >
      <div className="flex flex-col gap-6">
        {errorText && (
          <div className="alert-warning" role="status">
            {errorText}
          </div>
        )}
        {personas.length === 0 && <p className="alert-info">{t('demo.noPersonas')}</p>}
        {personas.length > 0 && (
          <p className="flex items-center gap-2 text-sm text-ui-text">
            <Play className="h-4 w-4 shrink-0 text-action" aria-hidden="true" />
            Zu jeder Rolle gibt es einen kurzen Rundgang, auf Wunsch mit Ton.
          </p>
        )}
        {first && (
          <div>
            <PersonaDoor persona={first} t={t} primary />
            {work && (
              <Link href={workPath(work.key)} className="btn-ghost mt-2">
                Zuerst lesen: Ihre Arbeit {work.role}, Schritt für Schritt
              </Link>
            )}
          </div>
        )}
        {client && (
          <section aria-labelledby="demo-client">
            <h2 id="demo-client" className="mb-2 text-sm font-medium text-ui-muted">
              {BRAND.clientTerm}
            </h2>
            <PersonaDoor persona={client} t={t} primary={!first} />
          </section>
        )}
        {team.length > 0 && (
          <section aria-labelledby="demo-team">
            <h2 id="demo-team" className="mb-2 text-sm font-medium text-ui-muted">
              Team
            </h2>
            <ul className="space-y-1.5">
              {team.map((persona) => (
                <li key={persona.key}>
                  <PersonaDoor persona={persona} t={t} />
                </li>
              ))}
            </ul>
          </section>
        )}
        {hasOwnAccount ? (
          <form action="/api/demo/sign-out" method="POST">
            <Button type="submit" variant="outline" className="w-full">
              {t('demo.backToAccount')}
            </Button>
          </form>
        ) : (
          <Link href="/register" className="btn-outline w-full">
            {t('demo.ownAccount')}
          </Link>
        )}
        <Link href={LANDING_ROUTE} className="btn-ghost self-start">
          {t('demo.about')}
        </Link>
      </div>
    </AuthShell>
  )
}

function PersonaDoor({
  persona,
  t,
  primary = false,
}: {
  persona: DemoPersona
  t: ReturnType<typeof createTranslator>
  primary?: boolean
}) {
  return (
    <form action="/api/demo/sign-in" method="POST">
      <input type="hidden" name="persona" value={persona.key} />
      <button
        type="submit"
        className={`flex min-h-[60px] w-full items-center gap-3 rounded-md px-4 py-3 text-start transition-colors ${
          primary
            ? 'bg-action text-on-action hover:bg-action-strong'
            : 'bg-ui-subtle text-ui-text hover:bg-action-soft'
        }`}
        aria-label={t('demo.signInAs').replace('«0»', persona.label)}
      >
        <span className="min-w-0 flex-1">
          <span className="block font-medium">
            {persona.side === 'resident' ? persona.name : persona.label}
          </span>
          <span className={`block text-sm ${primary ? 'opacity-80' : 'text-ui-muted'}`}>
            {persona.description}
          </span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 opacity-60" aria-hidden="true" />
      </button>
    </form>
  )
}
