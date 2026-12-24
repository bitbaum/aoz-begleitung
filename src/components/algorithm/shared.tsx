'use client'

import {
  RESIDENT_DIMENSIONS,
  RESIDENT_FACTORS,
  SCORED_FACTOR_COUNT,
} from '@/lib/config/resident-factors'
import {
  RESEARCH_SOURCES,
  EVIDENCE_STRENGTH_CONFIG,
  type EvidenceStrength,
} from '@/lib/config/algorithm-docs'

// =============================================================================
// Derived Constants from Config (SSOT)
// =============================================================================

/** @see SCORED_FACTOR_COUNT — one definition, re-exported here for existing imports. */
export const FACTOR_COUNT = SCORED_FACTOR_COUNT
export const DIMENSION_COUNT = RESIDENT_DIMENSIONS.length
export const SOURCE_COUNT = RESEARCH_SOURCES.length

// =============================================================================
// Utility Functions
// =============================================================================

export function getFactorsByDimension(dimensionId: string) {
  return Object.values(RESIDENT_FACTORS)
    .filter((f) => f.dimension === dimensionId && f.weight > 0)
    .sort((a, b) => b.weight - a.weight)
}

export function getDimensionRationale(
  dimensionId: string,
  factorCount: number,
  strongEvidenceCount: number,
): string {
  const rationales: Record<string, string> = {
    lifestyle:
      "Höchstes Gewicht: Schlafrhythmus und Sauberkeit haben die stärkste experimentelle Evidenz als Konfliktauslöser (RCT-Studien, n=3'098). v2.0: erhöht von 30% auf 35%.",
    social:
      'Kommunikation (Sprache) und Privatsphäre sind durch BFH-HSLU 2024 (1\'000 Familien) als "kritisch" bestätigt. Stabile Gewichtung bei 25%.',
    practical:
      'Rauchen ist nicht-verhandelbar (Gesundheitsrecht), andere Faktoren haben geringere Konfliktevidenz. v2.0: reduziert von 25% auf 20%.',
    requirements:
      'Binäre Anforderungen (Rollstuhl, Einzelzimmer) – kein Kompromiss möglich. Blockieren statt gewichten.',
  }
  return (
    rationales[dimensionId] ||
    `${factorCount} Faktoren, davon ${strongEvidenceCount} mit starker Evidenz.`
  )
}

export function formatDate(isoDate: string): string {
  const months = [
    'Januar',
    'Februar',
    'März',
    'April',
    'Mai',
    'Juni',
    'Juli',
    'August',
    'September',
    'Oktober',
    'November',
    'Dezember',
  ]
  const [year, month, day] = isoDate.split('-').map(Number)
  return `${day}. ${months[month - 1]} ${year}`
}

// =============================================================================
// Shared Components
// =============================================================================

export function EvidenceStrengthBadge({ strength }: { strength: EvidenceStrength }) {
  const config = EVIDENCE_STRENGTH_CONFIG[strength]
  const colorClasses: Record<string, string> = {
    green: 'bg-status-success/15 text-status-success-text',
    yellow: 'bg-status-warning/15 text-status-warning-text',
    gray: 'bg-ui-subtle text-ui-muted',
  }
  return <span className={`chip ${colorClasses[config.color]}`}>{config.label}</span>
}

export function EvidenceStrengthBar({ strength }: { strength: EvidenceStrength }) {
  const barWidths: Record<EvidenceStrength, string> = {
    strong: 'w-full',
    moderate: 'w-2/3',
    preliminary: 'w-1/3',
  }
  const barColors: Record<EvidenceStrength, string> = {
    strong: 'bg-status-success',
    moderate: 'bg-status-warning',
    preliminary: 'bg-ui-muted',
  }
  return (
    <div className="meter">
      <div className={`meter-fill ${barColors[strength]} ${barWidths[strength]}`} />
    </div>
  )
}

export function ProcessStep({
  number,
  title,
  description,
  icon,
}: {
  number: number
  title: string
  description: string
  icon: React.ReactNode
}) {
  return (
    <div className="flex gap-3 sm:flex-col">
      <div className="mt-0.5 shrink-0 text-action">{icon}</div>
      <div>
        <h3 className="font-medium text-ui-text">
          {number}. {title}
        </h3>
        <p className="text-sm text-ui-muted">{description}</p>
      </div>
    </div>
  )
}

export function ScoreLevel({
  score,
  label,
  color,
  action,
}: {
  score: string
  label: string
  color: 'green' | 'emerald' | 'yellow' | 'orange' | 'red'
  action: string
}) {
  const colorClasses = {
    green: 'bg-score-excellent',
    emerald: 'bg-score-good',
    yellow: 'bg-score-medium',
    orange: 'bg-score-low',
    red: 'bg-score-critical',
  }

  return (
    <div className="tile p-3">
      <div className={`w-full h-2 rounded-sm ${colorClasses[color]} mb-2`} />
      <div className="font-bold text-ui-text">{score}</div>
      <div className="text-sm font-medium text-ui-muted">{label}</div>
      <div className="text-xs text-ui-muted mt-1">{action}</div>
    </div>
  )
}
