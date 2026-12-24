import { DateInput } from '@/components/ui/DateInput'
import { FoldSection } from '@/components/ui/FoldSection'
import { TextBox } from '@/components/ui/TextBox'
import {
  ACTIVITY_CATEGORY_LABELS,
  ACTIVITY_COST_LABELS,
  ACTIVITY_STATUS_LABELS,
  DISCOUNT_CARDS,
  type ActivityRecord,
} from '@/lib/config/activities'
import { COMMUNITY_LANGUAGES, COMMUNITY_LANGUAGE_ENDONYMS } from '@/lib/config/directory'

type ActivityFormFieldsProps = {
  activity?: ActivityRecord
}

function dateInputValue(value?: Date | null) {
  return value ? value.toISOString().slice(0, 10) : ''
}

/**
 * What an offer needs to be useful comes first; everything that can wait is
 * folded, and stays in the form while it is.
 */
export function ActivityFormFields({ activity }: ActivityFormFieldsProps) {
  return (
    <div className="space-y-4">
      {activity ? <input type="hidden" name="id" value={activity.id} /> : null}

      <div className="card space-y-4">
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-ui-text">Titel</span>
          <input
            name="title"
            defaultValue={activity?.title}
            required
            maxLength={160}
            className="input"
          />
        </label>
        <TextBox
          label="Beschreibung"
          name="description"
          defaultValue={activity?.description}
          required
          maxLength={2000}
          rows={4}
        />
        <div className="grid gap-4 md:grid-cols-2">
          <label className="space-y-1.5">
            <span className="text-sm font-medium text-ui-text">Kategorie</span>
            <select
              name="category"
              defaultValue={activity?.category ?? 'COMMUNITY'}
              className="input"
            >
              {Object.entries(ACTIVITY_CATEGORY_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1.5">
            <span className="text-sm font-medium text-ui-text">Kosten</span>
            <select name="cost" defaultValue={activity?.cost ?? 'FREE'} className="input">
              {Object.entries(ACTIVITY_COST_LABELS)
                // REDUCED predates the Freizeit costs: kept for rows that have it.
                .filter(([value]) => value !== 'REDUCED' || activity?.cost === 'REDUCED')
                .map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
            </select>
          </label>
          <label className="space-y-1.5">
            <span className="text-sm font-medium text-ui-text">Ort</span>
            <input
              name="location"
              maxLength={300}
              defaultValue={activity?.location ?? ''}
              className="input"
            />
          </label>
          <label className="space-y-1.5">
            <span className="text-sm font-medium text-ui-text">Zeitplan</span>
            <input
              name="schedule"
              maxLength={300}
              placeholder="z. B. jeden Dienstag, 18 Uhr"
              defaultValue={activity?.schedule ?? ''}
              className="input"
            />
          </label>
        </div>
      </div>

      <FoldSection title="Zeitraum und Kontakt" className="grid gap-4 md:grid-cols-2">
        <label className="space-y-1.5">
          <span className="text-sm font-medium text-ui-text">Startdatum</span>
          <DateInput
            name="startsAt"
            type="date"
            defaultValue={dateInputValue(activity?.startsAt)}
            className="input"
          />
        </label>
        <label className="space-y-1.5">
          <span className="text-sm font-medium text-ui-text">Enddatum</span>
          <DateInput
            name="endsAt"
            type="date"
            defaultValue={dateInputValue(activity?.endsAt)}
            className="input"
          />
        </label>
        <label className="space-y-1.5">
          <span className="text-sm font-medium text-ui-text">Gemeinde / Quartier</span>
          <input
            name="town"
            maxLength={80}
            placeholder="z. B. Zürich Altstetten"
            defaultValue={activity?.town ?? ''}
            className="input"
          />
        </label>
        <label className="space-y-1.5">
          <span className="text-sm font-medium text-ui-text">Webseite</span>
          <input
            name="website"
            type="url"
            maxLength={500}
            defaultValue={activity?.website ?? ''}
            className="input"
          />
        </label>
        <label className="space-y-1.5">
          <span className="text-sm font-medium text-ui-text">Telefon</span>
          <input
            name="phone"
            type="tel"
            maxLength={80}
            defaultValue={activity?.phone ?? ''}
            className="input"
          />
        </label>
        <label className="space-y-1.5">
          <span className="text-sm font-medium text-ui-text">Kostenhinweis</span>
          <input
            name="costNote"
            maxLength={300}
            defaultValue={activity?.costNote ?? ''}
            className="input"
          />
        </label>
      </FoldSection>

      <FoldSection title="Sprachen und Ermässigungen">
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-ui-text">Sprachen des Angebots</legend>
          <div className="flex flex-wrap gap-x-5 gap-y-1">
            {COMMUNITY_LANGUAGES.map((code) => (
              <label key={code} className="inline-flex min-h-[44px] items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="languages[]"
                  value={code}
                  defaultChecked={activity?.languages?.includes(code) ?? false}
                  className="h-5 w-5 accent-action"
                />
                {COMMUNITY_LANGUAGE_ENDONYMS[code]}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-ui-text">
            Akzeptierte Ermässigungskarten
          </legend>
          <div className="flex flex-wrap gap-x-5 gap-y-1">
            {DISCOUNT_CARDS.map((card) => (
              <label key={card.id} className="inline-flex min-h-[44px] items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="discountCards[]"
                  value={card.id}
                  defaultChecked={activity?.discountCards?.includes(card.id) ?? false}
                  className="h-5 w-5 accent-action"
                />
                {card.name}
              </label>
            ))}
          </div>
        </fieldset>
      </FoldSection>

      <FoldSection title="Veröffentlichung" defaultOpen>
        <label className="space-y-1.5">
          <span className="text-sm font-medium text-ui-text">Status</span>
          <select name="status" defaultValue={activity?.status ?? 'DRAFT'} className="input">
            {Object.entries(ACTIVITY_STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-h-[44px] items-center gap-3">
          <input
            type="checkbox"
            name="highlight"
            value="true"
            defaultChecked={activity?.highlight ?? false}
            className="h-5 w-5 accent-action"
          />
          <span className="text-sm text-ui-text">Im Portal hervorheben</span>
        </label>
      </FoldSection>
    </div>
  )
}
