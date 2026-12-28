import type { TeamTaskKind } from '@/lib/config/team-tasks'

// =============================================================================
// Shared types for dashboard components
// =============================================================================

/** How many wait in all, for queues whose rows are only the longest waits. */
export type DeskTotals = Partial<
  Record<
    | 'criticalIncidents'
    | 'overdueFollowUps'
    | 'overdueCheckIns'
    | 'dueSoonCheckIns'
    | 'proposalsAwaitingStaff'
    | 'waitingThreads'
    | 'waitingApplications'
    | 'pendingApprovals'
    | 'expiringFacts'
    | 'unplacedResidents'
    | 'pendingTransfers'
    | 'unfinishedMoves'
    | 'openMaintenance'
    | 'teamTasks',
    number
  >
> & { teamTaskKinds?: Partial<Record<TeamTaskKind, number>> }

export interface OverdueCheckIn {
  id: string
  residentCode: string
  residentDisplayName: string | null
  residentId: string
  unitCode: string
  daysSinceLastCheckIn: number
  supportLevel: string
  isVeryOverdue?: boolean
}

export interface DueSoonCheckIn {
  id: string
  residentCode: string
  residentDisplayName: string | null
  residentId: string
  unitCode: string
  daysUntilDue: number
  supportLevel: string
}

export interface UnplacedResident {
  id: string
  code: string
  displayName: string | null
  createdAt: Date
}

export interface CriticalIncident {
  id: string
  type: string
  unitCode: string
  unitId: string
  daysSinceCreated: number
}

export interface PendingTransferRequest {
  id: string
  residentCode: string
  residentDisplayName: string | null
  /** Code of the unit the resident wants to leave; null if unplaced. */
  unitCode: string | null
  daysSinceCreated: number
}

/** «Umzug nicht abgeschlossen» — moved out, never moved in. */
export interface UnfinishedMove {
  residentId: string
  name: string
  /** The flat they left; null if unknown. */
  unitCode: string | null
  /** Days since that placement ended; null if it has no end date. */
  daysSince: number | null
}

export interface ProposalAwaitingStaff {
  id: string
  title: string
  unitCode: string
  daysWaiting: number
}

/**
 * Problem unit based on ACTUAL incidents (evidence-based)
 */
export interface ProblemUnit {
  id: string
  code: string
  /** Number of interpersonal incidents in the last 30 days */
  incidentCount: number
  /** Weighted score based on incident severity */
  problemScore: number
  /** Number of unresolved incidents */
  unresolvedCount: number
  /** Most common type of incident (e.g., NOISE_COMPLAINT) */
  primaryIssue: string
}
