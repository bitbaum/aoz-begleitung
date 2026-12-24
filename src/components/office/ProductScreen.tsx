import { Check, Minus } from 'lucide-react'
import { SectionHeader } from '@/components/ui/Page'
import { BRAND, hasModule } from '@/lib/config/brand'
import { MODULES } from '@/lib/config/modules'
import { availableLocales } from '@/lib/i18n'
import { STAFF_ROLE_COUNT } from '@/lib/office/facts'

/**
 * What this installation is: read from its preset. Shown, not edited: the
 * preset is code, reviewed and tested like the rest, and applies on deploy.
 */
export function ProductScreen() {
  const facts = [
    { label: 'Name', value: BRAND.productName },
    { label: 'Organisation', value: BRAND.orgName },
    { label: 'Anrede im Produkt', value: BRAND.clientTermPlural },
    { label: 'Zuständige Rolle', value: BRAND.careTeam },
    {
      label: 'Sprachen im Portal',
      value: availableLocales()
        .map((locale) => locale.endonym)
        .join(', '),
    },
    { label: 'Rollen im Team', value: String(STAFF_ROLE_COUNT) },
  ]
  return (
    <div className="space-y-10">
      <dl className="sheet">
        {facts.map((fact) => (
          <div key={fact.label} className="sheet-row flex-col items-start gap-0.5 sm:flex-row">
            <dt className="text-sm text-ui-muted sm:w-52 sm:shrink-0">{fact.label}</dt>
            <dd className="font-medium text-ui-text">{fact.value}</dd>
          </div>
        ))}
      </dl>
      <section className="space-y-3">
        <SectionHeader
          title="Module"
          description="Was ausgeschaltet ist, fehlt überall: im Menü, in den Rechten und unter seiner Adresse."
        />
        <ul className="sheet">
          {MODULES.map((module) => {
            const on = hasModule(module.id)
            const Icon = on ? Check : Minus
            return (
              <li key={module.id} className="sheet-row">
                <Icon
                  className={`h-5 w-5 shrink-0 ${on ? 'text-action' : 'text-ui-muted'}`}
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-ui-text">{module.label}</span>
                  <span className="block text-sm text-ui-muted">{module.description}</span>
                </span>
                <span className="text-sm text-ui-muted">{on ? 'Ein' : 'Aus'}</span>
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}
