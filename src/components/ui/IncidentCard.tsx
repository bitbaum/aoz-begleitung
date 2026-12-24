/**
 * Incident display components
 */

import { Glyph } from '@/components/ui/Glyph'
import { INCIDENT_TYPE_LABELS, UI_LABELS } from '@/lib/constants/labels'
import { formatRelativeDate, getSeverityBorderClass } from '@/lib/utils/formatting'
import { Badge } from './Badge'
import { residentName } from '@/lib/utils/resident-name'

interface IncidentCardProps {
  incident: {
    id: string
    date: Date | string
    type: string
    category: string
    severity: string
    description: string
    resolution?: string | null
    resolvedAt?: Date | string | null
    resident?: { code: string; displayName: string | null } | null
    housingUnit?: { code: string } | null
  }
  showUnit?: boolean
  showResident?: boolean
  compact?: boolean
}

export function IncidentCard({
  incident,
  showUnit = false,
  showResident = false,
  compact = false,
}: IncidentCardProps) {
  const categoryIcon =
    incident.category === 'MAINTENANCE'
      ? 'wrench'
      : incident.category === 'SAFETY'
        ? 'alert'
        : 'message'

  const typeLabel = INCIDENT_TYPE_LABELS[incident.type] || incident.type

  if (compact) {
    return (
      <div
        className={`p-3 bg-ui-subtle rounded-lg border-l-4 ${getSeverityBorderClass(incident.severity)}`}
      >
        <div className="flex items-start justify-between">
          <div>
            <p className="font-medium text-ui-text text-sm">{typeLabel}</p>
            <p className="text-sm text-ui-muted">
              {showUnit && incident.housingUnit && `${incident.housingUnit.code}`}
              {showUnit && incident.housingUnit && showResident && incident.resident && ' • '}
              {showResident && incident.resident && residentName(incident.resident)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs text-ui-muted">{formatRelativeDate(incident.date)}</p>
            {!incident.resolvedAt && (
              <Badge variant="pending" className="text-xs">
                {UI_LABELS.open}
              </Badge>
            )}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div
      className={`p-4 bg-ui-subtle rounded-lg border-l-4 ${getSeverityBorderClass(incident.severity)}`}
    >
      <div className="flex items-start justify-between">
        <div className="flex items-start gap-3">
          <Glyph name={categoryIcon} className="h-5 w-5 shrink-0 text-action" />
          <div>
            <p className="font-medium text-ui-text">{typeLabel}</p>
            <p className="text-sm text-ui-muted mt-1">{incident.description}</p>
            {showResident && incident.resident && (
              <p className="text-sm text-ui-muted mt-1">
                Betrifft: {residentName(incident.resident)}
              </p>
            )}
          </div>
        </div>
        <div className="text-right text-sm">
          <p className="text-ui-muted">{formatRelativeDate(incident.date)}</p>
          {incident.resolvedAt ? (
            <Badge variant="active">{UI_LABELS.resolved}</Badge>
          ) : (
            <Badge variant="pending">{UI_LABELS.open}</Badge>
          )}
        </div>
      </div>
      {incident.resolution && (
        <div className="mt-3 pt-3 border-t border-ui-border">
          <p className="text-sm text-ui-muted">
            <span className="font-medium">{UI_LABELS.solution}</span> {incident.resolution}
          </p>
        </div>
      )}
    </div>
  )
}
