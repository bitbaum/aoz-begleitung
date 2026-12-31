/**
 * Tab navigation components
 */

'use client'

import { useEffect, useRef } from 'react'
import Link from '@/components/ui/Link'

/**
 * One tab item, for all three tab components. It was written out three times
 * at `min-h-[40px]` — under the 44px floor on every filter row in the staff
 * UI (measured on /residents). One definition, so the floor is one edit.
 */
const TAB_ITEM =
  'rounded-full px-4 py-2 text-sm font-medium transition-colors min-h-[44px] inline-flex items-center whitespace-nowrap'

interface Tab {
  id: string
  label: string
  count?: number
}

interface TabsProps {
  tabs: Tab[]
  activeTab: string
  onChange: (tabId: string) => void
}

export function Tabs({ tabs, activeTab, onChange }: TabsProps) {
  return (
    <div
      className="scroll-fade flex w-fit max-w-full gap-1 rounded-full bg-ui-surface p-1"
      role="tablist"
    >
      {tabs.map((tab) => (
        <button
          key={tab.id}
          onClick={() => onChange(tab.id)}
          role="tab"
          aria-selected={activeTab === tab.id}
          id={`tab-${tab.id}`}
          aria-controls={`tabpanel-${tab.id}`}
          className={`${TAB_ITEM} ${
            activeTab === tab.id ? 'bg-action text-on-action' : 'text-ui-muted hover:text-action'
          }`}
        >
          {/* One inline run, so the space between label and count survives:
              inside the flex item a whitespace-only text node is dropped and
              innerText read "Platziert12". */}
          <span>
            {tab.label}
            {tab.count !== undefined && (
              <>
                {' '}
                <span className="text-xs opacity-75">{tab.count}</span>
              </>
            )}
          </span>
        </button>
      ))}
    </div>
  )
}

interface TabButtonProps {
  children: React.ReactNode
  active?: boolean
  onClick?: () => void
}

export function TabButton({ children, active = false, onClick }: TabButtonProps) {
  return (
    <button
      onClick={onClick}
      role="tab"
      aria-selected={active}
      className={`${TAB_ITEM} ${
        active ? 'bg-action text-on-action' : 'text-ui-muted hover:text-action'
      }`}
    >
      {children}
    </button>
  )
}

interface StaticTabsProps {
  children: React.ReactNode
}

export function StaticTabs({ children }: StaticTabsProps) {
  return (
    <div
      className="scroll-fade flex w-fit max-w-full gap-1 rounded-full bg-ui-surface p-1"
      role="tablist"
    >
      {children}
    </div>
  )
}

// =============================================================================
// TabLink / TabLinkGroup - URL-based filter navigation (server components)
// =============================================================================

/**
 * Container for a row of `TabLink`s.
 *
 * These look like tabs but behave like navigation: every item is an `<a>` that
 * loads a new URL, and there is no tabpanel in the document that the "tab"
 * controls. Per the WAI-ARIA practices that makes them links inside a
 * navigation landmark — NOT `role="tab"` inside `role="tablist"`. Using the tab
 * roles here produced two real defects: axe `aria-required-parent` (critical,
 * `role="tab"` with no tablist ancestor) and links that no longer expose the
 * `link` role to assistive tech or `getByRole('link')`.
 */
const TAB_LINK_GROUP_STYLES = {
  boxed: 'scroll-fade flex w-fit max-w-full gap-1 rounded-full bg-ui-surface p-1',
  underline: 'scroll-fade flex gap-1',
} as const

export function TabLinkGroup({
  label,
  variant = 'boxed',
  children,
}: {
  label: string
  variant?: keyof typeof TAB_LINK_GROUP_STYLES
  children: React.ReactNode
}) {
  return (
    <nav aria-label={label} className={TAB_LINK_GROUP_STYLES[variant]}>
      {children}
    </nav>
  )
}

interface TabLinkProps {
  href: string
  label: string
  count?: number
  active?: boolean
}

export function TabLink({ href, label, count, active = false }: TabLinkProps) {
  const link = useRef<HTMLAnchorElement>(null)
  // A long row scrolls sideways: the open one must not be the hidden one.
  useEffect(() => {
    const row = link.current?.parentElement
    if (!active || !row || !link.current) return
    const [tab, frame] = [link.current.getBoundingClientRect(), row.getBoundingClientRect()]
    row.scrollLeft += tab.left + tab.width / 2 - (frame.left + frame.width / 2)
  }, [active])
  return (
    <Link
      ref={link}
      href={href}
      aria-current={active ? 'page' : undefined}
      className={`${TAB_ITEM} ${
        active ? 'bg-action text-on-action' : 'text-ui-muted hover:text-action'
      }`}
    >
      {/* One inline run with a literal space — see Tabs above. */}
      <span>
        {label}
        {count !== undefined && (
          <>
            {' '}
            <span className={`text-xs opacity-75`}>{count}</span>
          </>
        )}
      </span>
    </Link>
  )
}

// =============================================================================
// TabPanel - Content area for a tab (accessibility wrapper)
// =============================================================================

interface TabPanelProps {
  id: string
  children: React.ReactNode
  className?: string
}

export function TabPanel({ id, children, className = '' }: TabPanelProps) {
  return (
    <div role="tabpanel" id={`tabpanel-${id}`} aria-labelledby={`tab-${id}`} className={className}>
      {children}
    </div>
  )
}
