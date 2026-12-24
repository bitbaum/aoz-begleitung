import { TabLink, TabLinkGroup } from '@/components/ui/Tabs'

/**
 * "Which half of my domain am I looking at" — one definition, shared by
 * `/learning` and `/opportunities`.
 *
 * Both pages split the integration domain the same way, so they must LOOK the
 * same way too: a coach who learns the control on one page has learned it on
 * the other.
 */

export interface BoardSwitcherItem {
  id: string
  label: string
  href: string
}

interface Props {
  items: readonly BoardSwitcherItem[]
  current: string
  /** Names the group for screen readers — "Bereich", "Ansicht". */
  label: string
}

export function BoardSwitcher({ items, current, label }: Props) {
  return (
    <TabLinkGroup label={label}>
      {items.map((item) => (
        <TabLink key={item.id} href={item.href} label={item.label} active={item.id === current} />
      ))}
    </TabLinkGroup>
  )
}
