import type { AuthUser } from '@/lib/auth'
import { sharedAuthEnabled } from '@/lib/auth/shared/runtime'
import { BRAND } from '@/lib/config/brand'
import { demoEnabled } from '@/lib/simulation/demo-ticket'

const SIDES = [
  { side: 'staff', label: 'Als Team ansehen' },
  { side: 'resident', label: `Als ${BRAND.clientTerm} ansehen` },
] as const

/** The way into the demo for whoever runs the product: one tap, no code. */
export function DemoDoor({ viewer }: { viewer: AuthUser }) {
  if (viewer.isSimulated || !demoEnabled() || !sharedAuthEnabled()) return null
  return (
    <section aria-labelledby="demo-door" className="card mb-8 space-y-4">
      <div>
        <h2 id="demo-door" className="text-lg font-semibold text-ui-text">
          Demo zeigen
        </h2>
        <p className="mt-1 text-sm text-ui-muted">
          Mit erfundenen Personen. Oben auf der Seite wechseln Sie jederzeit die Ansicht. Für Ihre
          echten Daten melden Sie sich danach wieder an.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {SIDES.map(({ side, label }) => (
          <form key={side} action="/api/demo/sign-in" method="POST">
            <input type="hidden" name="side" value={side} />
            <button type="submit" className={side === 'staff' ? 'btn-primary' : 'btn-outline'}>
              {label}
            </button>
          </form>
        ))}
        <a href="/demo" className="btn-ghost">
          Andere Rolle
        </a>
      </div>
    </section>
  )
}
