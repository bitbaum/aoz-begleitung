import { STAFF_LANGUAGE } from '@/lib/config/staff-language'
import { Download, FileText } from 'lucide-react'
import type { StaffCapabilities } from '@/lib/auth/role-policy'
import {
  CAREER_PANEL_TEXT as T,
  CAREER_SUPPORT_LEVEL_STAFF_HINTS,
  CAREER_SUPPORT_LEVEL_STAFF_TEXT,
  CV_FORMAT_NAMES,
  CV_FORMATS,
  CV_LANGUAGE_ENDONYMS,
  CV_LANGUAGES,
  RECOGNITION_STAFF_TEXT,
  careerProfileHasContent,
} from '@/lib/config/career'
import { TASK_MIX_TASK_LABELS } from '@/lib/config/task-mix'
import { documentVisibleToStaff, staffCareerAccess } from '@/lib/career/access'
import { formatYearMonth, languageName } from '@/lib/career/cv-model'
import { listCvFiles, loadCareerProfile } from '@/lib/career/data'
import { formatDate } from '@/lib/utils'

/**
 * «Laufbahn» on the client's dossier: what the client wrote about their goals,
 * languages and experience, their CV files, and the CV generated from it.
 *
 * Every part is checked against `staffCareerAccess` HERE, on the server, and
 * what a viewer may not see is never fetched into the markup. The support
 * level shows for every holder of `career:read`; the rest only while the
 * client shares it. The page renders this only for `career:read`, so
 * Liegenschaften never reaches it.
 */
export async function CareerPanel({
  residentId,
  viewer,
}: {
  residentId: string
  viewer: StaffCapabilities
}) {
  const { profile, exists } = await loadCareerProfile(residentId)
  const access = staffCareerAccess(viewer, exists ? profile : null)
  if (!access.supportLevel) return null

  const files = access.cvFiles
    ? (await listCvFiles(residentId)).filter((file) =>
        documentVisibleToStaff({ category: 'CV', uploadedByKind: file.uploadedByKind }, profile),
      )
    : []
  const period = (from: string | null, to: string | null, current = false) =>
    [formatYearMonth(from, STAFF_LANGUAGE), current ? T.today : formatYearMonth(to, STAFF_LANGUAGE)]
      .filter(Boolean)
      .join(' – ')

  return (
    <section className="card space-y-4" aria-labelledby="career-panel-title">
      <div>
        <h2 id="career-panel-title" className="text-lg font-semibold text-ui-text">
          {T.title}
        </h2>
        <p className="text-sm text-ui-muted">{T.subtitle}</p>
      </div>

      <div>
        <p className="eyebrow">{T.supportLevel}</p>
        <p className="text-sm text-ui-text">
          <span className="font-medium">
            {CAREER_SUPPORT_LEVEL_STAFF_TEXT[profile.supportLevel]}
          </span>
          {' — '}
          {CAREER_SUPPORT_LEVEL_STAFF_HINTS[profile.supportLevel]}
        </p>
        <p className="text-xs text-ui-muted mt-1">{T.supportLevelNote}</p>
      </div>

      {!access.profile ? (
        <p className="text-sm text-ui-muted">{T.notShared}</p>
      ) : !careerProfileHasContent(profile) ? (
        <p className="text-sm text-ui-muted">{T.empty}</p>
      ) : (
        <dl className="space-y-3 text-sm">
          {profile.headline && <Row label={T.headline}>{profile.headline}</Row>}
          {profile.goalTasks.length > 0 && (
            <Row label={T.goalTasks}>
              {profile.goalTasks.map((task) => TASK_MIX_TASK_LABELS[task]).join(' · ')}
            </Row>
          )}
          {profile.goalRoles.length > 0 && (
            <Row label={T.goalRoles}>{profile.goalRoles.join(' · ')}</Row>
          )}
          {profile.languages.length > 0 && (
            <Row label={T.languages}>
              {profile.languages
                .map(
                  (lang) =>
                    `${languageName(lang.code, STAFF_LANGUAGE)} ${lang.level === 'NATIVE' ? `(${T.native})` : lang.level}`,
                )
                .join(' · ')}
            </Row>
          )}
          {profile.experience.length > 0 && (
            <Row label={T.experience}>
              <ul className="space-y-1">
                {profile.experience.map((job, i) => (
                  <li key={i}>
                    <span className="font-medium">{job.role}</span>
                    {[job.organisation, job.place, period(job.from, job.to, job.current)]
                      .filter(Boolean)
                      .map((part) => ` · ${part}`)
                      .join('')}
                  </li>
                ))}
              </ul>
            </Row>
          )}
          {profile.education.length > 0 && (
            <Row label={T.education}>
              <ul className="space-y-1">
                {profile.education.map((entry, i) => (
                  <li key={i}>
                    <span className="font-medium">{entry.what}</span>
                    {[
                      entry.where,
                      period(entry.from, entry.to),
                      entry.completed === true
                        ? T.completed
                        : entry.completed === false
                          ? T.notCompleted
                          : null,
                      entry.recognisedInCh ? RECOGNITION_STAFF_TEXT[entry.recognisedInCh] : null,
                    ]
                      .filter(Boolean)
                      .map((part) => ` · ${part}`)
                      .join('')}
                  </li>
                ))}
              </ul>
            </Row>
          )}
          {profile.skills.length > 0 && <Row label={T.skills}>{profile.skills.join(', ')}</Row>}
          {(profile.hoursPerWeek || profile.availableFrom) && (
            <Row label={T.availability}>
              {[
                profile.hoursPerWeek ? `${profile.hoursPerWeek} ${T.hoursPerWeek}` : null,
                profile.availableFrom
                  ? `${T.from} ${formatDate(new Date(`${profile.availableFrom}T12:00:00Z`))}`
                  : null,
              ]
                .filter(Boolean)
                .join(', ')}
            </Row>
          )}
          {profile.drivingLicences.length > 0 && (
            <Row label={T.drivingLicence}>{profile.drivingLicences.join(', ')}</Row>
          )}
        </dl>
      )}

      {access.cvFiles && (
        <div className="space-y-3 border-t border-ui-border pt-4">
          <div>
            <p className="eyebrow">{T.cvFiles}</p>
            {files.length === 0 ? (
              <p className="text-sm text-ui-muted">{T.noCvFiles}</p>
            ) : (
              <ul className="mt-1 space-y-1">
                {files.map((file) => (
                  <li key={file.id} className="flex items-center gap-2 text-sm">
                    <FileText className="h-4 w-4 text-ui-muted" aria-hidden />
                    <a
                      className="truncate text-action underline"
                      href={`/api/residents/${residentId}/documents/${file.id}`}
                    >
                      {file.fileName}
                    </a>
                    <span className="text-xs text-ui-muted">{formatDate(file.createdAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {exists && careerProfileHasContent(profile) && (
            <div>
              <p className="eyebrow">{T.generate}</p>
              <p className="text-xs text-ui-muted">{T.generateHint}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {CV_LANGUAGES.flatMap((language) =>
                  CV_FORMATS.map((format) => (
                    <a
                      key={`${language}-${format}`}
                      className="btn-outline inline-flex items-center gap-1.5 text-sm"
                      href={`/api/residents/${residentId}/cv?format=${format}&lang=${language}`}
                      download
                    >
                      <Download className="h-4 w-4" aria-hidden />
                      {CV_FORMAT_NAMES[format]} · {CV_LANGUAGE_ENDONYMS[language]}
                    </a>
                  )),
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium text-ui-muted">{label}</dt>
      <dd className="text-ui-text">{children}</dd>
    </div>
  )
}
