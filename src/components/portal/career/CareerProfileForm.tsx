'use client'

import { FoldSection } from '@/components/ui/FoldSection'
import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Plus, Trash2 } from 'lucide-react'
import {
  CAREER_GOAL_TASKS,
  CAREER_LANGUAGE_LEVELS,
  CAREER_LIMITS,
  CAREER_SUPPORT_LEVELS,
  DRIVING_LICENCE_CATEGORIES,
  RECOGNITION_STATES,
  type CareerEducation,
  type CareerExperience,
  type CareerLanguageLevelId,
  type CareerProfile,
} from '@/lib/config/career'
import { useLocale, useT } from '@/lib/i18n/LocaleProvider'
import { careerLanguageNames, careerTranslator, monthNames } from '@/lib/i18n/career-labels'
import { taskMixTaskLabel } from '@/lib/i18n/opportunity-labels'
import { TextBox } from '@/components/ui/TextBox'
import { DateInput } from '@/components/ui/DateInput'
import { YearMonthInput } from './YearMonthInput'
import { CvAssist } from './CvAssist'
import { CvPanel, type CvFile } from './CvPanel'

const emptyJob = (): CareerExperience => ({
  role: '',
  organisation: null,
  place: null,
  from: null,
  to: null,
  current: false,
  description: null,
})

const emptyEducation = (): CareerEducation => ({
  what: '',
  where: null,
  from: null,
  to: null,
  completed: null,
  recognisedInCh: null,
})

const lines = (value: string[]) => value.join('\n')
const fromLines = (text: string) => text.split('\n').map((line) => line.trim())

/**
 * The whole career page below the photo: support level, sharing, goals,
 * languages, experience, education, CV details — and the AI helper and CV
 * files, which write into the SAME unsaved state, so nothing reaches the
 * profile until the client presses Save.
 *
 * Mobile first: one column, every list entry a card with its own remove
 * button, and plain text areas (one entry per line) where a chip editor
 * would be fiddly on a phone.
 */
export function CareerProfileForm({
  residentId,
  initial,
  saved,
  hasPhoto,
  cvFiles,
  knownLanguages,
  languageLevels,
}: {
  residentId: string
  initial: CareerProfile
  saved: boolean
  hasPhoto: boolean
  cvFiles: CvFile[]
  /** Languages already in the client's own profile, offered by name. */
  knownLanguages: readonly string[]
  /** What a completed language test already proves, by language. */
  languageLevels: Readonly<Partial<Record<string, CareerLanguageLevelId>>>
}) {
  const router = useRouter()
  const t = useT()
  const c = careerTranslator(t)
  const locale = useLocale()
  const [profile, setProfile] = useState<CareerProfile>(initial)
  const [savedProfile, setSavedProfile] = useState(saved ? JSON.stringify(initial) : null)
  // Raw text of the one-per-line boxes, kept as typed so an empty line being
  // written is not swallowed mid-keystroke.
  const [rolesText, setRolesText] = useState(lines(initial.goalRoles))
  const [skillsText, setSkillsText] = useState(lines(initial.skills))
  const [status, setStatus] = useState<'idle' | 'saving' | 'error'>('idle')
  const [errorText, setErrorText] = useState<string | null>(null)
  const [invalid, setInvalid] = useState<string[]>([])

  const months = useMemo(() => monthNames(locale.id), [locale.id])
  const languageOptions = useMemo(
    () =>
      careerLanguageNames(locale.id, [
        ...profile.languages.map((row) => row.code),
        ...knownLanguages,
      ]),
    [locale.id, profile.languages, knownLanguages],
  )
  // Said once in the profile: offered here by name, with the level a test has proven.
  const knownUnused = languageOptions.filter(
    (option) =>
      knownLanguages.includes(option.code) &&
      !profile.languages.some((row) => row.code === option.code),
  )

  const current: CareerProfile = {
    ...profile,
    goalRoles: fromLines(rolesText).filter(Boolean),
    skills: fromLines(skillsText).filter(Boolean),
  }
  const dirty = savedProfile !== JSON.stringify(current)

  function set<K extends keyof CareerProfile>(key: K, value: CareerProfile[K]) {
    setProfile((p) => ({ ...p, [key]: value }))
  }
  function setJob(i: number, patch: Partial<CareerExperience>) {
    set(
      'experience',
      profile.experience.map((job, j) => (j === i ? { ...job, ...patch } : job)),
    )
  }
  function setEducation(i: number, patch: Partial<CareerEducation>) {
    set(
      'education',
      profile.education.map((entry, j) => (j === i ? { ...entry, ...patch } : entry)),
    )
  }
  const isInvalid = (path: string) => invalid.some((p) => p === path || p.startsWith(`${path}.`))

  /** The AI helper and the file panel hand back a whole profile; lists re-sync. */
  function replaceProfile(next: CareerProfile) {
    setProfile(next)
    setRolesText(lines(next.goalRoles))
    setSkillsText(lines(next.skills))
  }

  async function save(event: React.FormEvent) {
    event.preventDefault()
    setStatus('saving')
    setErrorText(null)
    setInvalid([])
    try {
      const response = await fetch('/api/portal/profile/career', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        // Entries the client started and left blank are not entries.
        body: JSON.stringify({
          ...current,
          experience: current.experience.filter((job) => job.role.trim()),
          education: current.education.filter((entry) => entry.what.trim()),
        }),
      })
      const body = await response.json().catch(() => ({}))
      if (!body.success) {
        setStatus('error')
        setInvalid(Array.isArray(body.fields) ? body.fields : [])
        setErrorText(
          body.code === 'invalid'
            ? c('errorInvalid')
            : body.code === 'signedOut'
              ? t('error.signedOut')
              : t('error.saveFailed'),
        )
        return
      }
      setStatus('idle')
      setSavedProfile(JSON.stringify(current))
      router.replace('/portal/profile/career?saved=true', { scroll: false })
      router.refresh()
    } catch {
      setStatus('error')
      setErrorText(t('error.saveFailed'))
    }
  }

  return (
    <form onSubmit={save} className="space-y-3" noValidate>
      {/* Support level — first, because it is the question that decides
          how the rest of the help is given. */}
      <section className="card">
        <fieldset>
          <legend className="text-lg font-semibold text-ui-text">{c('supportTitle')}</legend>
          <p className="text-sm text-ui-muted mt-1">{c('supportNote')}</p>
          <div className="mt-3 space-y-2">
            {CAREER_SUPPORT_LEVELS.map((level) => (
              <label
                key={level}
                className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                  profile.supportLevel === level
                    ? 'border-action bg-action-soft'
                    : 'border-ui-border hover:border-ui-border-strong'
                }`}
              >
                <input
                  type="radio"
                  name="supportLevel"
                  value={level}
                  checked={profile.supportLevel === level}
                  onChange={() => set('supportLevel', level)}
                  className="mt-1"
                />
                <span>
                  <span className="block text-sm font-medium text-ui-text">
                    {c(`support.${level}`)}
                  </span>
                  <span className="block text-sm text-ui-muted">{c(`supportHint.${level}`)}</span>
                </span>
              </label>
            ))}
          </div>
          <p className="mt-2 text-sm text-ui-muted">{c('supportAlwaysVisible')}</p>
        </fieldset>

        <label className="mt-5 flex items-start gap-3">
          <input
            type="checkbox"
            className="mt-1"
            checked={profile.shareWithCoaches}
            onChange={(e) => set('shareWithCoaches', e.target.checked)}
          />
          <span>
            <span className="block text-sm font-medium text-ui-text">{c('shareLabel')}</span>
            <span className="block text-sm text-ui-muted">{c('shareHint')}</span>
          </span>
        </label>

        <label className="mt-3 flex items-start gap-3">
          <input
            type="checkbox"
            className="mt-1"
            checked={profile.shareWithHousemates}
            onChange={(e) => set('shareWithHousemates', e.target.checked)}
          />
          <span>
            <span className="block text-sm font-medium text-ui-text">
              {c('shareHousematesLabel')}
            </span>
            <span className="block text-sm text-ui-muted">{c('shareHousematesHint')}</span>
          </span>
        </label>
      </section>

      {/* Without a configured provider the helper answers that it is unavailable
          and that everything can be typed by hand — the form works either way. */}
      <CvAssist current={current} cvFiles={cvFiles} onApply={replaceProfile} />

      <FoldSection title={c('aboutTitle')}>
        <label className="block">
          <span className="label">{c('headlineLabel')}</span>
          <input
            className="input"
            value={profile.headline ?? ''}
            maxLength={CAREER_LIMITS.headline}
            aria-invalid={isInvalid('headline') || undefined}
            onChange={(e) => set('headline', e.target.value)}
          />
        </label>
        <TextBox
          label={c('summaryLabel')}
          hint={c('summaryHint')}
          value={profile.summary ?? ''}
          onValueChange={(value) => set('summary', value)}
          maxLength={CAREER_LIMITS.summary}
          rows={4}
        />
      </FoldSection>

      <FoldSection title={c('goalsTitle')}>
        <fieldset>
          <legend className="label">{c('goalTasksLabel')}</legend>
          <p className="text-sm text-ui-muted">{c('goalTasksHint')}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {CAREER_GOAL_TASKS.map((task) => {
              const on = profile.goalTasks.includes(task)
              return (
                <label
                  key={task}
                  className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm cursor-pointer ${
                    on
                      ? 'border-action bg-ui-subtle text-ui-text'
                      : 'border-ui-border text-ui-muted'
                  }`}
                >
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={on}
                    onChange={() =>
                      set(
                        'goalTasks',
                        on
                          ? profile.goalTasks.filter((x) => x !== task)
                          : [...profile.goalTasks, task],
                      )
                    }
                  />
                  {taskMixTaskLabel(t, task)}
                </label>
              )
            })}
          </div>
        </fieldset>
        <TextBox
          label={c('goalRolesLabel')}
          hint={c('onePerLine')}
          value={rolesText}
          onValueChange={setRolesText}
          rows={3}
        />
        <TextBox
          label={c('skillsLabel')}
          hint={c('onePerLine')}
          value={skillsText}
          onValueChange={setSkillsText}
          rows={4}
        />
      </FoldSection>

      <FoldSection title={c('languagesTitle')} hint={c('levelHint')}>
        {profile.languages.map((lang, i) => (
          <div key={i} className="flex flex-wrap items-end gap-2">
            <label className="min-w-0 flex-1">
              <span className="label">{c('languageLabel')}</span>
              <select
                className="input"
                value={lang.code}
                onChange={(e) =>
                  set(
                    'languages',
                    profile.languages.map((r, j) => (j === i ? { ...r, code: e.target.value } : r)),
                  )
                }
              >
                {languageOptions.map(({ code, name }) => (
                  <option key={code} value={code}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label className="w-36">
              <span className="label">{c('levelLabel')}</span>
              <select
                className="input"
                value={lang.level}
                onChange={(e) =>
                  set(
                    'languages',
                    profile.languages.map((r, j) =>
                      j === i
                        ? {
                            ...r,
                            level: e.target.value as CareerProfile['languages'][number]['level'],
                          }
                        : r,
                    ),
                  )
                }
              >
                {CAREER_LANGUAGE_LEVELS.map((level) => (
                  <option key={level} value={level}>
                    {level === 'NATIVE' ? c('levelNative') : level}
                  </option>
                ))}
              </select>
            </label>
            <RemoveButton
              label={c('remove')}
              onClick={() =>
                set(
                  'languages',
                  profile.languages.filter((_, j) => j !== i),
                )
              }
            />
          </div>
        ))}
        {profile.languages.length < CAREER_LIMITS.maxLanguages && (
          <div className="flex flex-wrap gap-2">
            {knownUnused.map(({ code, name }) => (
              <AddButton
                key={code}
                label={name}
                onClick={() =>
                  set('languages', [
                    ...profile.languages,
                    { code, level: languageLevels[code] ?? 'A1' },
                  ])
                }
              />
            ))}
            <AddButton
              label={c('addLanguage')}
              onClick={() => {
                const used = new Set(profile.languages.map((r) => r.code))
                const next = languageOptions.find((o) => !used.has(o.code))?.code ?? 'de'
                set('languages', [...profile.languages, { code: next, level: 'A1' }])
              }}
            />
          </div>
        )}
      </FoldSection>

      <FoldSection title={c('experienceTitle')} hint={c('experienceHint')}>
        {profile.experience.map((job, i) => (
          <div key={i} className="tile p-3 space-y-3">
            <div className="flex items-start gap-2">
              <label className="block min-w-0 flex-1">
                <span className="label">{c('roleLabel')}</span>
                <input
                  className="input"
                  value={job.role}
                  maxLength={CAREER_LIMITS.shortText}
                  aria-invalid={isInvalid(`experience.${i}`) || undefined}
                  onChange={(e) => setJob(i, { role: e.target.value })}
                />
              </label>
              <RemoveButton
                label={c('remove')}
                onClick={() =>
                  set(
                    'experience',
                    profile.experience.filter((_, j) => j !== i),
                  )
                }
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="label">{c('organisationLabel')}</span>
                <input
                  className="input"
                  value={job.organisation ?? ''}
                  maxLength={CAREER_LIMITS.shortText}
                  onChange={(e) => setJob(i, { organisation: e.target.value })}
                />
              </label>
              <label className="block">
                <span className="label">{c('placeLabel')}</span>
                <input
                  className="input"
                  value={job.place ?? ''}
                  maxLength={CAREER_LIMITS.shortText}
                  onChange={(e) => setJob(i, { place: e.target.value })}
                />
              </label>
              <YearMonthInput
                legend={c('fromLabel')}
                value={job.from}
                onChange={(from) => setJob(i, { from })}
                monthLabel={c('monthLabel')}
                yearLabel={c('yearLabel')}
                monthNames={months}
                unknownMonth={c('monthLabel')}
                invalid={isInvalid(`experience.${i}`)}
              />
              <YearMonthInput
                legend={c('toLabel')}
                value={job.current ? null : job.to}
                onChange={(to) => setJob(i, { to })}
                monthLabel={c('monthLabel')}
                yearLabel={c('yearLabel')}
                monthNames={months}
                unknownMonth={c('monthLabel')}
                disabled={job.current}
                invalid={isInvalid(`experience.${i}`)}
              />
            </div>
            <label className="flex items-center gap-2 text-sm text-ui-text">
              <input
                type="checkbox"
                checked={job.current}
                onChange={(e) =>
                  setJob(i, { current: e.target.checked, to: e.target.checked ? null : job.to })
                }
              />
              {c('currentLabel')}
            </label>
            <TextBox
              label={c('descriptionLabel')}
              value={job.description ?? ''}
              onValueChange={(description) => setJob(i, { description })}
              maxLength={CAREER_LIMITS.description}
              rows={2}
            />
          </div>
        ))}
        {profile.experience.length < CAREER_LIMITS.maxExperience && (
          <AddButton
            label={c('addExperience')}
            onClick={() => set('experience', [...profile.experience, emptyJob()])}
          />
        )}
      </FoldSection>

      <FoldSection title={c('educationTitle')}>
        {profile.education.map((entry, i) => (
          <div key={i} className="tile p-3 space-y-3">
            <div className="flex items-start gap-2">
              <label className="block min-w-0 flex-1">
                <span className="label">{c('whatLabel')}</span>
                <input
                  className="input"
                  value={entry.what}
                  maxLength={CAREER_LIMITS.shortText}
                  aria-invalid={isInvalid(`education.${i}`) || undefined}
                  onChange={(e) => setEducation(i, { what: e.target.value })}
                />
              </label>
              <RemoveButton
                label={c('remove')}
                onClick={() =>
                  set(
                    'education',
                    profile.education.filter((_, j) => j !== i),
                  )
                }
              />
            </div>
            <label className="block">
              <span className="label">{c('whereLabel')}</span>
              <input
                className="input"
                value={entry.where ?? ''}
                maxLength={CAREER_LIMITS.shortText}
                onChange={(e) => setEducation(i, { where: e.target.value })}
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <YearMonthInput
                legend={c('fromLabel')}
                value={entry.from}
                onChange={(from) => setEducation(i, { from })}
                monthLabel={c('monthLabel')}
                yearLabel={c('yearLabel')}
                monthNames={months}
                unknownMonth={c('monthLabel')}
              />
              <YearMonthInput
                legend={c('toLabel')}
                value={entry.to}
                onChange={(to) => setEducation(i, { to })}
                monthLabel={c('monthLabel')}
                yearLabel={c('yearLabel')}
                monthNames={months}
                unknownMonth={c('monthLabel')}
              />
              <label className="block">
                <span className="label">{c('completedLabel')}</span>
                <select
                  className="input"
                  value={entry.completed === null ? '' : entry.completed ? 'yes' : 'no'}
                  onChange={(e) =>
                    setEducation(i, {
                      completed: e.target.value === '' ? null : e.target.value === 'yes',
                    })
                  }
                >
                  <option value="">{c('answerUnknown')}</option>
                  <option value="yes">{c('answerYes')}</option>
                  <option value="no">{c('answerNo')}</option>
                </select>
              </label>
              <label className="block">
                <span className="label">{c('recognisedLabel')}</span>
                <select
                  className="input"
                  value={entry.recognisedInCh ?? ''}
                  onChange={(e) =>
                    setEducation(i, {
                      recognisedInCh: (RECOGNITION_STATES as readonly string[]).includes(
                        e.target.value,
                      )
                        ? (e.target.value as CareerEducation['recognisedInCh'])
                        : null,
                    })
                  }
                >
                  <option value="">{c('answerUnknown')}</option>
                  <option value="YES">{c('answerYes')}</option>
                  <option value="IN_PROGRESS">{c('recognisedInProgress')}</option>
                  <option value="NO">{c('answerNo')}</option>
                </select>
              </label>
            </div>
          </div>
        ))}
        {profile.education.length < CAREER_LIMITS.maxEducation && (
          <AddButton
            label={c('addEducation')}
            onClick={() => set('education', [...profile.education, emptyEducation()])}
          />
        )}
      </FoldSection>

      <FoldSection title={c('furtherTitle')}>
        <fieldset>
          <legend className="label">{c('drivingLabel')}</legend>
          <div className="mt-2 flex flex-wrap gap-3">
            {DRIVING_LICENCE_CATEGORIES.map((category) => (
              <label key={category} className="inline-flex items-center gap-1.5 text-sm">
                <input
                  type="checkbox"
                  checked={profile.drivingLicences.includes(category)}
                  onChange={(e) =>
                    set(
                      'drivingLicences',
                      e.target.checked
                        ? [...profile.drivingLicences, category]
                        : profile.drivingLicences.filter((x) => x !== category),
                    )
                  }
                />
                {category}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="label">{c('hoursLabel')}</span>
            <input
              className="input"
              type="number"
              inputMode="numeric"
              min={1}
              max={CAREER_LIMITS.maxHoursPerWeek}
              value={profile.hoursPerWeek ?? ''}
              aria-invalid={isInvalid('hoursPerWeek') || undefined}
              onChange={(e) =>
                set('hoursPerWeek', e.target.value === '' ? null : Number(e.target.value))
              }
            />
          </label>
          <label className="block">
            <span className="label">{c('availableFromLabel')}</span>
            <DateInput
              locale={locale.intlTag}
              className="input"
              value={profile.availableFrom ?? ''}
              onChange={(e) => set('availableFrom', e.target.value || null)}
            />
          </label>
        </div>
      </FoldSection>

      <FoldSection title={c('cvTitle')} hint={c('cvContactHint')}>
        <div className="grid gap-3 sm:grid-cols-2">
          <TextInput
            label={c('cvNameLabel')}
            value={profile.cvName}
            onChange={(v) => set('cvName', v)}
            autoComplete="name"
          />
          <TextInput
            label={c('cvPlaceLabel')}
            value={profile.cvPlace}
            onChange={(v) => set('cvPlace', v)}
            autoComplete="address-level2"
          />
          <TextInput
            label={c('cvPhoneLabel')}
            value={profile.cvPhone}
            onChange={(v) => set('cvPhone', v)}
            type="tel"
            autoComplete="tel"
          />
          <TextInput
            label={c('cvEmailLabel')}
            value={profile.cvEmail}
            onChange={(v) => set('cvEmail', v)}
            type="email"
            autoComplete="email"
            invalid={isInvalid('cvEmail')}
          />
        </div>
        <label className="flex items-start gap-3">
          <input
            type="checkbox"
            className="mt-1"
            disabled={!hasPhoto}
            checked={profile.cvIncludePhoto && hasPhoto}
            onChange={(e) => set('cvIncludePhoto', e.target.checked)}
          />
          <span>
            <span className="block text-sm font-medium text-ui-text">{c('cvPhotoLabel')}</span>
            {!hasPhoto && (
              <span className="block text-sm text-ui-muted">{c('cvPhotoMissing')}</span>
            )}
          </span>
        </label>
      </FoldSection>

      {/* Sticky on a phone: a long form must not hide its only Save button. */}
      <div className="save-bar">
        {errorText && (
          <div role="alert" className="alert-error mb-3">
            {errorText}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={status === 'saving'} className="btn-primary">
            {status === 'saving' ? t('action.saving') : t('action.save')}
          </button>
          {dirty && <span className="text-sm text-ui-muted">{c('unsaved')}</span>}
        </div>
      </div>

      <CvPanel
        residentId={residentId}
        files={cvFiles}
        profile={current}
        canGenerate={savedProfile !== null && !dirty}
      />
    </form>
  )
}

function TextInput({
  label,
  value,
  onChange,
  type = 'text',
  autoComplete,
  invalid,
}: {
  label: string
  value: string | null
  onChange: (value: string) => void
  type?: 'text' | 'email' | 'tel'
  autoComplete?: string
  invalid?: boolean
}) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      <input
        className="input"
        type={type}
        value={value ?? ''}
        maxLength={CAREER_LIMITS.shortText}
        autoComplete={autoComplete}
        aria-invalid={invalid || undefined}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  )
}

function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="btn-outline inline-flex items-center gap-2" onClick={onClick}>
      <Plus className="h-4 w-4" aria-hidden />
      {label}
    </button>
  )
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      className="btn-ghost mt-6 inline-flex h-10 w-10 shrink-0 items-center justify-center"
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      <Trash2 className="h-4 w-4" aria-hidden />
    </button>
  )
}
