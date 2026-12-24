import { ChevronDown } from 'lucide-react'
import Link from 'next/link'
import type { LearningRecord } from '@/lib/db'
import {
  LEARNING_CATEGORY_LABELS,
  LEARNING_KIND_LABELS,
  LEARNING_LABELS,
  LEARNING_STATUS_LABELS,
  STAFF_LEARNING_ACTION_COPY,
  STAFF_LEARNING_FORM_COPY,
  learningAttribution,
  type LearningCategoryId,
  type LearningKindId,
  type LearningStatusId,
} from '@/lib/config/learning'
import { formatDate } from '@/lib/utils'
import { residentName } from '@/lib/utils/resident-name'
import { ROLE_LABELS } from '@/lib/constants/labels'
import { LearningRecordActions } from '@/components/residents/LearningRecordActions'
import { deleteLearningRecord, updateLearningRecord } from '@/lib/actions/learning'

type ResidentSummary = {
  id: string
  code: string
  displayName: string | null
  supportLevel: string | null
  placements: { housingUnit: { code: string } }[]
}

export type LearningBoardRecord = LearningRecord & {
  resident: ResidentSummary
  recordedByUser?: { role: string } | null
  fromApplication?: { id: string } | null
}

interface IntegrationBoardProps {
  records: LearningBoardRecord[]
  emptyLabel: string
  emptyAction?: React.ReactNode
  /** Staff who may write learning get edit and delete on every card. */
  canWrite?: boolean
}

function statusBadge(status: string): string {
  if (status === 'COMPLETED') return 'badge badge-active'
  if (status === 'IN_PROGRESS') return 'badge badge-pending'
  if (status === 'PLANNED') return 'badge'
  return 'badge badge-inactive'
}

export function IntegrationBoard({
  records,
  emptyLabel,
  emptyAction,
  canWrite = false,
}: IntegrationBoardProps) {
  if (records.length === 0) {
    return (
      <div className="card text-center py-10">
        <p className="text-sm text-ui-muted">{emptyLabel}</p>
        {emptyAction ? <div className="mt-4 flex justify-center">{emptyAction}</div> : null}
      </div>
    )
  }

  return (
    <ul className="sheet">
      {records.map((record) => {
        const unitCode = record.resident.placements[0]?.housingUnit.code
        const facts: [string, string | number][] = []
        if (record.provider) facts.push([LEARNING_LABELS.provider, record.provider])
        if (record.category)
          facts.push([
            LEARNING_LABELS.category,
            LEARNING_CATEGORY_LABELS[record.category as LearningCategoryId] || record.category,
          ])
        if (record.cefrLevel)
          facts.push([
            LEARNING_LABELS.cefr,
            [record.languageCode, record.cefrLevel].filter(Boolean).join(' '),
          ])
        if (record.hours != null) facts.push([LEARNING_LABELS.hours, record.hours])
        if (record.startedAt) facts.push([LEARNING_LABELS.startedAt, formatDate(record.startedAt)])
        if (record.completedAt)
          facts.push([LEARNING_LABELS.completedAt, formatDate(record.completedAt)])

        return (
          <li key={record.id}>
            {/* One line per entry; everything recorded about it is a tap away. */}
            <details className="group">
              <summary className="sheet-row cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                <span className="flex min-w-0 flex-1 flex-col items-start gap-x-3 gap-y-1.5 sm:flex-row sm:items-center">
                  <span className="w-full min-w-0 flex-1">
                    <span className="block font-medium leading-snug text-ui-text">
                      {record.title}
                    </span>
                    <span className="block text-sm leading-snug text-ui-muted">
                      {residentName(record.resident)} ·{' '}
                      {LEARNING_KIND_LABELS[record.kind as LearningKindId]}
                    </span>
                  </span>
                  <span className={statusBadge(record.status)}>
                    {LEARNING_STATUS_LABELS[record.status as LearningStatusId]}
                  </span>
                </span>
                <ChevronDown
                  className="h-4 w-4 shrink-0 text-ui-border-strong transition-transform group-open:rotate-180"
                  aria-hidden="true"
                />
              </summary>
              <div className="space-y-3 px-4 pb-4 sm:px-5">
                <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
                  {facts.map(([label, value]) => (
                    <div key={label}>
                      <dt className="text-xs text-ui-muted">{label}</dt>
                      <dd className="text-ui-text">{value}</dd>
                    </div>
                  ))}
                </dl>
                {record.notes && (
                  <p className="whitespace-pre-wrap text-sm text-ui-text">{record.notes}</p>
                )}
                <p className="text-xs text-ui-muted">
                  {learningAttribution(record, record.recordedByUser, ROLE_LABELS)}
                  {record.fromApplication ? ` · ${LEARNING_LABELS.generatedFromOpportunity}` : ''}
                </p>
                <Link href={`/residents/${record.resident.id}`} className="btn-soft">
                  {residentName(record.resident)}
                  {unitCode ? ` · ${unitCode}` : ''}
                </Link>
                {canWrite ? (
                  <LearningRecordActions
                    record={record}
                    formCopy={STAFF_LEARNING_FORM_COPY}
                    copy={STAFF_LEARNING_ACTION_COPY}
                    audience="staff"
                    updateAction={updateLearningRecord}
                    deleteAction={deleteLearningRecord}
                  />
                ) : null}
              </div>
            </details>
          </li>
        )
      })}
    </ul>
  )
}
