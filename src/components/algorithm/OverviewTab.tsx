'use client'

import { Brain, Users, Scale } from 'lucide-react'
import { RESIDENT_DIMENSIONS } from '@/lib/config/resident-factors'
import {
  FACTOR_COUNT,
  DIMENSION_COUNT,
  getFactorsByDimension,
  ProcessStep,
  ScoreLevel,
} from './shared'
import {
  COMPATIBILITY_SCORE_LABELS,
  SCORE_LEVEL_ACTION_LABELS,
} from '@/lib/constants/labels/scores'
import { ALGORITHM_OVERVIEW_LABELS } from '@/lib/constants/labels'

export function OverviewTab() {
  return (
    <div className="space-y-4">
      {/* How it Works */}
      <section className="card">
        <h2 className="mb-4 text-lg font-semibold text-ui-text">
          {ALGORITHM_OVERVIEW_LABELS.howItWorksTitle}
        </h2>

        <div className="grid gap-5 sm:grid-cols-3">
          <ProcessStep
            number={1}
            title={ALGORITHM_OVERVIEW_LABELS.processStep1Title}
            description={ALGORITHM_OVERVIEW_LABELS.processStep1Desc}
            icon={<Users className="w-6 h-6" />}
          />
          <ProcessStep
            number={2}
            title={ALGORITHM_OVERVIEW_LABELS.processStep2Title}
            description={ALGORITHM_OVERVIEW_LABELS.processStep2Desc(FACTOR_COUNT)}
            icon={<Brain className="w-6 h-6" />}
          />
          <ProcessStep
            number={3}
            title={ALGORITHM_OVERVIEW_LABELS.processStep3Title}
            description={ALGORITHM_OVERVIEW_LABELS.processStep3Desc}
            icon={<Scale className="w-6 h-6" />}
          />
        </div>
      </section>

      {/* Scientific Methodology Summary */}
      <section className="card">
        <h2 className="mb-4 text-lg font-semibold text-ui-text">
          {ALGORITHM_OVERVIEW_LABELS.scienceMethodTitle}
        </h2>
        <div className="text-ui-muted space-y-2">
          <p>{ALGORITHM_OVERVIEW_LABELS.scienceMethodP1}</p>
          <p>{ALGORITHM_OVERVIEW_LABELS.scienceMethodP2}</p>
        </div>
      </section>

      {/* Dimensions with Visual Weight Bars */}
      <section className="card">
        <h2 className="mb-4 text-lg font-semibold text-ui-text">
          {ALGORITHM_OVERVIEW_LABELS.dimensionsSectionTitle(DIMENSION_COUNT)}
        </h2>

        <ul className="space-y-4">
          {RESIDENT_DIMENSIONS.map((dim) => {
            const pct = Math.round(dim.weight * 100)
            return (
              <li key={dim.id}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-medium text-ui-text">{dim.label}</span>
                  <span className="shrink-0 text-sm tabular-nums text-ui-text">{pct}%</span>
                </div>
                <div className="meter mt-1.5" aria-hidden="true">
                  <div className="meter-fill bg-action" style={{ width: `${pct}%` }} />
                </div>
                <p className="mt-1.5 text-sm text-ui-muted">
                  {dim.description} ({getFactorsByDimension(dim.id).length} Faktoren)
                </p>
              </li>
            )
          })}
        </ul>
      </section>

      {/* Score Scale */}
      <section className="card">
        <h2 className="mb-4 text-lg font-semibold text-ui-text">
          {ALGORITHM_OVERVIEW_LABELS.scoreInterpTitle}
        </h2>

        <p className="text-ui-muted mb-6">{ALGORITHM_OVERVIEW_LABELS.scoreInterpDesc}</p>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <ScoreLevel
            score="80-100"
            label={COMPATIBILITY_SCORE_LABELS.excellent}
            color="green"
            action={SCORE_LEVEL_ACTION_LABELS.excellent}
          />
          <ScoreLevel
            score="60-79"
            label={COMPATIBILITY_SCORE_LABELS.good}
            color="emerald"
            action={SCORE_LEVEL_ACTION_LABELS.good}
          />
          <ScoreLevel
            score="40-59"
            label={COMPATIBILITY_SCORE_LABELS.moderate}
            color="yellow"
            action={SCORE_LEVEL_ACTION_LABELS.moderate}
          />
          <ScoreLevel
            score="20-39"
            label={COMPATIBILITY_SCORE_LABELS.low}
            color="orange"
            action={SCORE_LEVEL_ACTION_LABELS.low}
          />
          <ScoreLevel
            score="0-19"
            label={COMPATIBILITY_SCORE_LABELS.critical}
            color="red"
            action={SCORE_LEVEL_ACTION_LABELS.critical}
          />
        </div>
      </section>

      {/* Version Footer */}
      <div className="text-center text-sm text-ui-muted pt-4">
        {ALGORITHM_OVERVIEW_LABELS.lastUpdated}
      </div>
    </div>
  )
}
