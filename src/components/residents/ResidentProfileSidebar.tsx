import { Glyph } from '@/components/ui/Glyph'
import type { Resident } from '@/lib/db'
import {
  SLEEP_SCHEDULE_LABELS,
  SOCIAL_STYLE_LABELS,
  SMOKING_STATUS_LABELS,
  MOBILITY_NEED_LABELS,
  LANGUAGE_LABELS,
  DIET_LABELS,
  RECYCLING_KNOWLEDGE_LABELS,
  ROOM_SHARING_STATUS_LABELS,
  SUPPORT_LEVEL_LABELS,
  MEDICAL_DOC_TYPE_LABELS,
  RESIDENT_PROFILE_SIDEBAR_LABELS,
  getLabel,
} from '@/lib/constants'
import { SPOT_TYPE_ICONS } from '@/lib/config/placement-spots'
import { getEligibleSpotTypes } from '@/lib/config/placement-spots'
import { RESIDENT_FACTORS, UNKNOWN_FACTOR_LABEL } from '@/lib/config/resident-factors'
import { DetailRow } from '@/components/ui/Card'
import { FoldSection } from '@/components/ui/FoldSection'

export interface ResidentProfileSidebarProps {
  resident: Pick<
    Resident,
    | 'hasMedicalDocumentation'
    | 'medicalDocType'
    | 'roomSharingStatus'
    | 'sleepSchedule'
    | 'noiseTolerance'
    | 'cleanlinessPractice'
    | 'socialStyle'
    | 'privacyNeed'
    | 'smokingStatus'
    | 'languages'
    | 'choresContribution'
    | 'recyclingKnowledge'
    | 'mobilityNeeds'
    | 'supportLevel'
    | 'hasNightDisturbances'
    | 'needsQuietEnvironment'
    | 'hasSleepEquipment'
    | 'medicalEquipment'
    | 'dietaryNeeds'
    | 'sharedBathroom'
    | 'sharedKitchen'
    | 'petTolerance'
    | 'notes'
  >
}

/** Yes / no / "noch nicht bekannt" — an unknown is never drawn as a "no". */
function PreferenceItem({ label, value }: { label: string; value: boolean | null }) {
  return (
    <div className="flex items-center gap-2 text-ui-muted">
      <span className={value ? 'text-status-success-text' : 'text-ui-muted'} aria-hidden="true">
        {value === null ? '?' : <Glyph name={value ? 'check' : 'circle'} />}
      </span>
      {label}
      {value === null && <span className="text-xs">({UNKNOWN_FACTOR_LABEL})</span>}
    </div>
  )
}

function ScaleRow({
  label,
  value,
  factorKey,
}: {
  label: string
  value: number | null
  factorKey: string
}) {
  const factor = RESIDENT_FACTORS[factorKey]
  const scaleFactor = factor?.type === 'scale' ? factor : null
  return (
    <div className="flex justify-between items-start">
      <dt className="text-ui-muted">{label}</dt>
      <dd className="text-right">
        <span className="text-ui-text font-medium">
          {value === null ? UNKNOWN_FACTOR_LABEL : `${value}/5`}
        </span>
        {scaleFactor && value !== null && (
          <span className="block text-xs text-ui-muted mt-0.5">
            {scaleFactor.lowLabel} – {scaleFactor.highLabel}
          </span>
        )}
      </dd>
    </div>
  )
}

export function ResidentProfileSidebar({ resident }: ResidentProfileSidebarProps) {
  return (
    <div className="space-y-3">
      {/* CRITICAL: Housing Authorization - Most important info at top */}
      {/* A hairline card like every other one; only a documented entitlement
          gets the info tint, so the tint means something when it appears. */}
      <div className={`card ${resident.hasMedicalDocumentation ? 'bg-status-info/8' : ''}`}>
        <h2 className="mb-4 hyphens-auto break-words text-lg font-semibold text-ui-text">
          {RESIDENT_PROFILE_SIDEBAR_LABELS.authCardTitle}
        </h2>
        <dl className="space-y-3 text-sm">
          <div className="flex items-center justify-between gap-3">
            <dt className="text-ui-muted">{RESIDENT_PROFILE_SIDEBAR_LABELS.authDocLabel}</dt>
            <dd
              className={`font-semibold ${resident.hasMedicalDocumentation ? 'text-status-info-text' : 'text-ui-muted'}`}
            >
              {resident.hasMedicalDocumentation
                ? RESIDENT_PROFILE_SIDEBAR_LABELS.authDocPresent
                : RESIDENT_PROFILE_SIDEBAR_LABELS.authDocAbsent}
            </dd>
          </div>
          {resident.hasMedicalDocumentation && resident.medicalDocType && (
            <div className="flex items-center justify-between gap-3">
              <dt className="text-ui-muted">{RESIDENT_PROFILE_SIDEBAR_LABELS.authForLabel}</dt>
              <dd className="font-semibold text-status-info-text">
                {getLabel(MEDICAL_DOC_TYPE_LABELS, resident.medicalDocType)}
              </dd>
            </div>
          )}
          <div className="flex items-center justify-between gap-3">
            <dt className="text-ui-muted">{RESIDENT_PROFILE_SIDEBAR_LABELS.roomSharingLabel}</dt>
            <dd className="font-medium text-ui-text">
              {getLabel(ROOM_SHARING_STATUS_LABELS, resident.roomSharingStatus)}
            </dd>
          </div>
          <div className="pt-2 border-t border-ui-border">
            <dt className="text-ui-muted text-xs mb-1">
              {RESIDENT_PROFILE_SIDEBAR_LABELS.eligibleTypesLabel}
            </dt>
            <dd className="flex flex-wrap gap-1">
              {getEligibleSpotTypes(resident.hasMedicalDocumentation, resident.medicalDocType).map(
                (type) => (
                  <span key={type} className="chip chip-neutral">
                    <Glyph name={SPOT_TYPE_ICONS[type as keyof typeof SPOT_TYPE_ICONS]} />{' '}
                    {type === 'BED'
                      ? RESIDENT_PROFILE_SIDEBAR_LABELS.spotTypeBed
                      : type === 'PRIVATE_ROOM'
                        ? RESIDENT_PROFILE_SIDEBAR_LABELS.spotTypePrivate
                        : RESIDENT_PROFILE_SIDEBAR_LABELS.spotTypeStudio}
                  </span>
                ),
              )}
            </dd>
          </div>
        </dl>
      </div>

      {/* Lifestyle & Daily Habits - Combined */}
      <FoldSection title={RESIDENT_PROFILE_SIDEBAR_LABELS.sectionLifestyle}>
        <dl className="space-y-2 text-sm">
          <DetailRow
            label={RESIDENT_PROFILE_SIDEBAR_LABELS.fieldSleepSchedule}
            value={getLabel(SLEEP_SCHEDULE_LABELS, resident.sleepSchedule)}
          />
          <ScaleRow
            label={RESIDENT_PROFILE_SIDEBAR_LABELS.fieldNoiseTolerance}
            value={resident.noiseTolerance}
            factorKey="noiseTolerance"
          />
          <ScaleRow
            label={RESIDENT_PROFILE_SIDEBAR_LABELS.fieldCleanliness}
            value={resident.cleanlinessPractice}
            factorKey="cleanlinessPractice"
          />
          <DetailRow
            label={RESIDENT_PROFILE_SIDEBAR_LABELS.fieldSocialStyle}
            value={getLabel(SOCIAL_STYLE_LABELS, resident.socialStyle)}
          />
          <ScaleRow
            label={RESIDENT_PROFILE_SIDEBAR_LABELS.fieldPrivacy}
            value={resident.privacyNeed}
            factorKey="privacyNeed"
          />
          <DetailRow
            label={RESIDENT_PROFILE_SIDEBAR_LABELS.fieldSmoking}
            value={getLabel(SMOKING_STATUS_LABELS, resident.smokingStatus)}
          />
        </dl>
      </FoldSection>

      {/* Languages & Background */}
      <FoldSection title={RESIDENT_PROFILE_SIDEBAR_LABELS.sectionLanguages}>
        <dl className="space-y-3 text-sm">
          <div>
            <dt className="text-ui-muted mb-2">{RESIDENT_PROFILE_SIDEBAR_LABELS.fieldLanguages}</dt>
            <dd className="flex flex-wrap gap-1">
              {(resident.languages ?? []).map((lang) => (
                <span key={lang} className="chip chip-neutral">
                  {getLabel(LANGUAGE_LABELS, lang)}
                </span>
              ))}
            </dd>
          </div>
        </dl>
      </FoldSection>

      {/* Household & Independence */}
      <FoldSection title={RESIDENT_PROFILE_SIDEBAR_LABELS.sectionHousehold}>
        <dl className="space-y-2 text-sm">
          <ScaleRow
            label={RESIDENT_PROFILE_SIDEBAR_LABELS.fieldChores}
            value={resident.choresContribution}
            factorKey="choresContribution"
          />
          <DetailRow
            label={RESIDENT_PROFILE_SIDEBAR_LABELS.fieldRecycling}
            value={getLabel(RECYCLING_KNOWLEDGE_LABELS, resident.recyclingKnowledge)}
          />
          <DetailRow
            label={RESIDENT_PROFILE_SIDEBAR_LABELS.fieldMobility}
            value={getLabel(MOBILITY_NEED_LABELS, resident.mobilityNeeds)}
          />
          <DetailRow
            label={RESIDENT_PROFILE_SIDEBAR_LABELS.fieldSupportLevel}
            value={getLabel(SUPPORT_LEVEL_LABELS, resident.supportLevel)}
          />
        </dl>
      </FoldSection>

      {/* Special Needs - Combined */}
      <FoldSection title={RESIDENT_PROFILE_SIDEBAR_LABELS.sectionNeeds}>
        <div className="space-y-2 text-sm">
          <PreferenceItem
            label={RESIDENT_PROFILE_SIDEBAR_LABELS.fieldNightDisturbances}
            value={resident.hasNightDisturbances}
          />
          <PreferenceItem
            label={RESIDENT_PROFILE_SIDEBAR_LABELS.fieldQuietEnv}
            value={resident.needsQuietEnvironment}
          />
          <PreferenceItem
            label={RESIDENT_PROFILE_SIDEBAR_LABELS.fieldSleepEquipment}
            value={resident.hasSleepEquipment}
          />
          <PreferenceItem
            label={RESIDENT_PROFILE_SIDEBAR_LABELS.fieldMedEquipment}
            value={resident.medicalEquipment}
          />
          {(resident.dietaryNeeds ?? []).length > 0 && (
            <div className="pt-2">
              <dt className="text-ui-muted mb-1">{RESIDENT_PROFILE_SIDEBAR_LABELS.fieldDiet}</dt>
              <dd className="flex flex-wrap gap-1">
                {(resident.dietaryNeeds ?? []).map((diet) => (
                  <span key={diet} className="chip chip-neutral">
                    {getLabel(DIET_LABELS, diet)}
                  </span>
                ))}
              </dd>
            </div>
          )}
        </div>
      </FoldSection>

      {/* Sharing Preferences */}
      <FoldSection title={RESIDENT_PROFILE_SIDEBAR_LABELS.sectionSharing}>
        <div className="space-y-2 text-sm">
          <PreferenceItem
            label={RESIDENT_PROFILE_SIDEBAR_LABELS.fieldSharedBathroom}
            value={resident.sharedBathroom}
          />
          <PreferenceItem
            label={RESIDENT_PROFILE_SIDEBAR_LABELS.fieldSharedKitchen}
            value={resident.sharedKitchen}
          />
          <PreferenceItem
            label={RESIDENT_PROFILE_SIDEBAR_LABELS.fieldPets}
            value={resident.petTolerance}
          />
        </div>
      </FoldSection>

      {/* Notes */}
      {resident.notes && (
        <div className="card">
          <h2 className="text-lg font-semibold text-ui-text mb-4">
            {RESIDENT_PROFILE_SIDEBAR_LABELS.notesTitle}
          </h2>
          <p className="text-sm text-ui-muted whitespace-pre-wrap">{resident.notes}</p>
        </div>
      )}
    </div>
  )
}
