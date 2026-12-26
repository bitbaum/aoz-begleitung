import Link from 'next/link'
import { getRequestTranslator } from '@/lib/i18n/request'
import { LOCALES } from '@/lib/i18n/locales'
import { formatDate } from '@/lib/utils'
import { ApartmentNameEditor } from './ApartmentNameEditor'

interface HousingUnitData {
  address: string | null
  /**
   * REQUIRED, not `nickname?:`. Same rule as `NamedResident.displayName` and
   * for the same reason (`lib/utils/unit-name.ts` states it): `null` means the
   * residents have not named this flat, a MISSING field means the query never
   * asked. Those are different facts, and while this was optional a query that
   * forgot to select it still type-checked — and rendered the generic
   * "Unterkunft" over a flat that had a name.
   */
  nickname: string | null
  totalRooms: number | null
  quietHours: string | null
  smokingAllowed: boolean | null
  petsAllowed: boolean | null
}

interface PlacementData {
  startDate: Date
  compatibilityScore: number | null
}

interface PortalHousingCardProps {
  placement: PlacementData
  housingUnit: HousingUnitData | undefined
}

export async function PortalHousingCard({ placement, housingUnit }: PortalHousingCardProps) {
  const { t, locale } = await getRequestTranslator()

  return (
    <div className="card">
      <div className="flex items-start justify-between mb-4">
        <div>
          {/*
            The name is EDITABLE here, because this is where it is shown. The
            editor existed all along and was rendered nowhere: it belonged to
            /portal/apartment, which is now a redirect. Displaying a name a
            resident cannot change — while the API to change it sits guarded,
            audited and unreachable — is the whole defect.
          */}
          <ApartmentNameEditor nickname={housingUnit?.nickname ?? null} />
          <p className="text-ui-muted">{housingUnit?.address}</p>
        </div>
      </div>

      {/* No compatibility score here. It is the staff's matching judgement
          about this person and the people they live with; shown to the
          resident it reads as a verdict on their household. */}
      <div className="grid grid-cols-2 gap-2 sm:gap-4 mb-4">
        <InfoBox
          label={t('dashboard.moveIn')}
          value={formatDate(placement.startDate, LOCALES[locale].intlTag)}
        />
        <InfoBox label={t('dashboard.rooms')} value={`${housingUnit?.totalRooms || 0}`} />
      </div>

      {/* House Rules Summary */}
      <div className="pt-4 border-t border-ui-border">
        <Link
          href="/portal/rules"
          className="inline-flex items-center min-h-[44px] text-sm text-action hover:underline"
        >
          {t('dashboard.houseRules')}
        </Link>
        <div className="flex flex-wrap gap-2">
          {housingUnit?.quietHours && (
            <span className="chip chip-neutral">
              {t('dashboard.quietHours')}: {housingUnit.quietHours}
            </span>
          )}
          <span className="chip chip-neutral">
            {housingUnit?.smokingAllowed ? t('dashboard.smokingAllowed') : t('dashboard.noSmoking')}
          </span>
          <span className="chip chip-neutral">
            {housingUnit?.petsAllowed ? t('dashboard.petsAllowed') : t('dashboard.noPets')}
          </span>
        </div>
      </div>
    </div>
  )
}

function InfoBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="tile p-3">
      <p className="text-xs text-ui-muted">{label}</p>
      <p className="font-semibold text-ui-text">{value}</p>
    </div>
  )
}
