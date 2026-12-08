import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { connection } from 'next/server'
import { notFound } from 'next/navigation'
import { and, eq, inArray } from 'drizzle-orm'
import { AuthShell } from '@/components/auth/AuthShell'
import { Button } from '@/components/ui/Button'
import { sharedAuthEnabled } from '@/lib/auth/shared/runtime'
import { db, resident, user } from '@/lib/db'
import { createTranslator } from '@/lib/i18n'
import { DEMO_PERSONAS, personaCode, type DemoPersona } from '@/lib/simulation/personas'
import { DEMO_UNLOCK_COOKIE, demoEnabled, isUnlocked } from '@/lib/simulation/demo-ticket'

export const metadata: Metadata = {
  title: 'Demo',
  robots: { index: false, follow: false },
}

type Props = { searchParams: Promise<{ error?: string }> }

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
 * /demo — see exactly what each role sees, in the simulated world.
 *
 * For AOZ staff and the owner to test the product themselves. Gated by ONE
 * access code from the box env (DEMO_ACCESS_CODE); without it this page does
 * not exist. Each persona is a simulated person holding the normal
 * permissions of its role, so a Jobcoach persona sees no housing. Nothing on
 * /login links here: real people never get a persona door.
 */
export default async function DemoPage({ searchParams }: Props) {
  await connection()
  if (!demoEnabled() || !sharedAuthEnabled()) notFound()
  const t = createTranslator('de')
  const { error } = await searchParams
  const unlocked = isUnlocked((await cookies()).get(DEMO_UNLOCK_COOKIE)?.value)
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
      <AuthShell title={t('demo.title')} subtitle={t('demo.subtitle')}>
        <form action="/api/demo/unlock" method="POST" className="flex flex-col gap-4">
          {errorText && (
            <div className="alert-error" role="alert">
              {errorText}
            </div>
          )}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="demo-code" className="label">
              {t('demo.accessCode')}
            </label>
            <input
              id="demo-code"
              name="code"
              type="password"
              autoComplete="off"
              required
              autoFocus
              className="input"
            />
          </div>
          <Button type="submit" className="w-full">
            {t('demo.unlock')}
          </Button>
        </form>
      </AuthShell>
    )
  }

  const personas = await seededPersonas()
  return (
    <AuthShell title={t('demo.title')} subtitle={t('demo.subtitle')}>
      <div className="flex flex-col gap-4">
        {errorText && (
          <div className="alert-warning" role="status">
            {errorText}
          </div>
        )}
        <p className="text-sm text-ui-muted">{t('demo.simulatedNote')}</p>
        <details className="card text-sm text-ui-text">
          <summary className="min-h-[44px] flex items-center cursor-pointer font-semibold">
            Gemeinsam vorführen und selbst ausprobieren
          </summary>
          <ol className="list-decimal ps-5 space-y-2 mt-2">
            <li>
              Beginnen Sie als Klient*in: Öffnen Sie Einsatzplätze und beantworten Sie den
              Vorschlag.
            </li>
            <li>
              Wählen Sie danach Jobcoach oder Freiwilligenarbeit und verfolgen Sie die Anfrage
              weiter.
            </li>
            <li>
              Für Wohnen: Melden Sie als Klient*in einen Schaden und bearbeiten Sie ihn als
              Liegenschaften.
            </li>
            <li>
              Für Sozialarbeit: Fragen Sie als Klient*in ein Gespräch an und antworten Sie im
              zuständigen Bereich.
            </li>
          </ol>
          <p className="mt-3 text-ui-muted">
            Für die Vorführung können Sie mehrere Browserprofile verwenden. Mitarbeitende öffnen die
            Demo auf ihrem eigenen Gerät. Ein Browserprofil hält jeweils eine Rolle. Alle teilen
            dieselben simulierten Daten: Änderungen können auch für andere sichtbar sein. Verwenden
            Sie hier keine echten Personendaten.
          </p>
        </details>
        {personas.length === 0 ? (
          <p className="alert-info">{t('demo.noPersonas')}</p>
        ) : (
          <>
            <h2 className="text-base font-semibold text-ui-text">{t('demo.personas')}</h2>
            <ul className="flex flex-col gap-2">
              {personas.map((persona) => (
                <li key={persona.key}>
                  <form action="/api/demo/sign-in" method="POST">
                    <input type="hidden" name="persona" value={persona.key} />
                    <button
                      type="submit"
                      className="btn-outline flex w-full min-h-[44px] flex-col items-start gap-0.5 text-left"
                      aria-label={t('demo.signInAs').replace('«0»', persona.label)}
                    >
                      <span className="font-semibold text-ui-text">{persona.label}</span>
                      <span className="text-xs text-ui-muted">
                        {persona.name} · {persona.description}
                      </span>
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </AuthShell>
  )
}
