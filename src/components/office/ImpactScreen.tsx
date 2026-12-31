import { MissionKPISection } from '@/components/analytics/MissionKPISection'
import { SubmitButton } from '@/components/ui'
import { DateInput } from '@/components/ui/DateInput'
import { FoldSection } from '@/components/ui/FoldSection'
import { getSystemConfig, saveSystemConfig } from '@/lib/actions/config'
import { calculateMissionKPIs } from '@/lib/analytics/mission-kpis'
import type { AuthUser } from '@/lib/auth'
import { hasPermission } from '@/lib/auth/role-policy'
import { PILOT_BASELINE_LABELS as L } from '@/lib/constants'
import { formatDateISO } from '@/lib/utils'

const MONTHS = 6

const FIELDS = [
  {
    name: 'pilotBaselineIncidentsPerMonth',
    label: L.incidentsLabel,
    hint: L.incidentsHint,
    step: '0.1',
  },
  {
    name: 'pilotBaselineRelocationsPerMonth',
    label: L.relocationsLabel,
    hint: L.relocationsHint,
    step: '0.1',
  },
  {
    name: 'pilotBaselineMediationHoursPerWeek',
    label: L.mediationHoursLabel,
    hint: L.mediationHoursHint,
    step: '0.5',
  },
] as const

/** Is it getting better? The pilot's figures next to the values from before it. */
export async function ImpactScreen({ viewer }: { viewer: AuthUser }) {
  const [kpis, baseline] = await Promise.all([
    calculateMissionKPIs(MONTHS, viewer),
    getSystemConfig(),
  ])
  const mayEdit = hasPermission(viewer, 'system:configure')
  const missing = baseline.pilotBaselineIncidentsPerMonth === null

  return (
    <div className="space-y-6">
      <div data-guide="impact-now">
        <MissionKPISection kpis={kpis} baseline={baseline} />
      </div>
      <div data-guide="impact-before">
        <FoldSection title={L.sectionTitle} hint={L.sectionDesc} defaultOpen={missing}>
          <form action={saveSystemConfig} className="space-y-5">
            <fieldset disabled={!mayEdit} className="grid gap-5 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="pilotStartDate">
                  {L.startDateLabel}
                </label>
                <DateInput
                  type="date"
                  id="pilotStartDate"
                  name="pilotStartDate"
                  defaultValue={
                    baseline.pilotStartDate ? formatDateISO(baseline.pilotStartDate) : ''
                  }
                  className="input"
                />
                <p className="mt-1 text-sm text-ui-muted">{L.startDateHint}</p>
              </div>
              {FIELDS.map((field) => (
                <div key={field.name}>
                  <label className="label" htmlFor={field.name}>
                    {field.label}
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    id={field.name}
                    name={field.name}
                    min="0"
                    step={field.step}
                    defaultValue={baseline[field.name] ?? ''}
                    className="input"
                  />
                  <p className="mt-1 text-sm text-ui-muted">{field.hint}</p>
                </div>
              ))}
            </fieldset>
            {mayEdit ? (
              <SubmitButton>{L.saveButton}</SubmitButton>
            ) : (
              <p className="text-sm text-ui-muted">{L.whoEnters}</p>
            )}
          </form>
        </FoldSection>
      </div>
    </div>
  )
}
