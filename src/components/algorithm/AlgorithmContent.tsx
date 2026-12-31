'use client'

import { useState } from 'react'
import Link from '@/components/ui/Link'
import { ArrowRight, Sparkles } from 'lucide-react'
import { Tabs, TabPanel } from '@/components/ui'
import { StatCard, StatStrip } from '@/components/ui/Card'
import { PageHeader } from '@/components/ui/Page'
import { FACTOR_COUNT, DIMENSION_COUNT, SOURCE_COUNT } from './shared'
import { OverviewTab } from './OverviewTab'
import { ScienceTab } from './ScienceTab'
import { DimensionsTab } from './DimensionsTab'
import { DataCollectionTab } from './DataCollectionTab'
import { TechnicalTab } from './TechnicalTab'
import { IntegrationTab } from './IntegrationTab'
import { INTEGRATION_TAB_LABELS } from '@/lib/constants/labels/integration-tab'
import { ALGORITHM_OVERVIEW_LABELS } from '@/lib/constants'

export function AlgorithmContent() {
  const [activeTab, setActiveTab] = useState('overview')
  const [expandedDimension, setExpandedDimension] = useState<string | null>(null)

  const tabs = [
    { id: 'overview', label: ALGORITHM_OVERVIEW_LABELS.tabOverview },
    { id: 'science', label: ALGORITHM_OVERVIEW_LABELS.tabScience },
    { id: 'dimensions', label: ALGORITHM_OVERVIEW_LABELS.tabFactors },
    { id: 'collection', label: ALGORITHM_OVERVIEW_LABELS.tabCollection },
    { id: 'technical', label: ALGORITHM_OVERVIEW_LABELS.tabTechnical },
    // Labour-market integration is the second domain this product claims an
    // evidence base for, and it had no surface at all. @see IntegrationTab
    { id: 'integration', label: INTEGRATION_TAB_LABELS.tab },
  ]

  return (
    <div className="max-w-5xl mx-auto">
      <div className="mb-6 space-y-6">
        <PageHeader
          title={ALGORITHM_OVERVIEW_LABELS.heroTitle}
          description={ALGORITHM_OVERVIEW_LABELS.heroDesc(FACTOR_COUNT, DIMENSION_COUNT)}
        />
        <StatStrip>
          <StatCard label={ALGORITHM_OVERVIEW_LABELS.tabFactors} value={FACTOR_COUNT} />
          <StatCard label={ALGORITHM_OVERVIEW_LABELS.tabDimensions} value={DIMENSION_COUNT} />
          <StatCard label={ALGORITHM_OVERVIEW_LABELS.sourcesLabel} value={SOURCE_COUNT} />
        </StatStrip>
      </div>

      {/* Navigation Tabs */}
      <div className="mb-6">
        <Tabs tabs={tabs} activeTab={activeTab} onChange={setActiveTab} />
      </div>

      {/* Tab Content — each tab button points aria-controls at `tabpanel-<id>`,
          so the visible panel must actually carry that id. Rendering the
          content bare left every aria-controls dangling (axe
          `aria-valid-attr-value`, critical). */}
      <TabPanel id={activeTab}>
        {activeTab === 'overview' && <OverviewTab />}
        {activeTab === 'science' && <ScienceTab />}
        {activeTab === 'dimensions' && (
          <DimensionsTab
            expandedDimension={expandedDimension}
            setExpandedDimension={setExpandedDimension}
          />
        )}
        {activeTab === 'collection' && <DataCollectionTab />}
        {activeTab === 'technical' && <TechnicalTab />}
        {activeTab === 'integration' && <IntegrationTab />}
      </TabPanel>

      {/* CTA Section */}
      <section className="mt-12 text-center py-12 px-6 bg-ui-subtle rounded-lg">
        <Sparkles className="w-10 h-10 text-action mx-auto mb-4" />
        <h2 className="text-xl sm:text-2xl font-bold text-ui-text mb-3">
          {ALGORITHM_OVERVIEW_LABELS.ctaTitle}
        </h2>
        <p className="text-ui-muted mb-6 max-w-lg mx-auto">{ALGORITHM_OVERVIEW_LABELS.ctaDesc}</p>
        <Link
          href="/matching"
          className="inline-flex items-center gap-2 px-6 py-3 bg-action text-on-action rounded-lg font-medium hover:bg-action/90 transition-colors"
        >
          {ALGORITHM_OVERVIEW_LABELS.ctaBtn}
          <ArrowRight className="w-4 h-4" />
        </Link>
      </section>
    </div>
  )
}
