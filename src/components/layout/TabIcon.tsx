import type { LucideIcon } from 'lucide-react'

/** Icon of a phone tab, with the count of what is waiting behind it. */
export function TabIcon({ Icon, count = 0 }: { Icon: LucideIcon; count?: number | null }) {
  return (
    <span className="tab-icon">
      <Icon className="h-5 w-5" aria-hidden="true" />
      {count ? (
        <span className="absolute end-1.5 top-0 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-action px-1 text-[10px] font-semibold leading-none text-on-action">
          {count > 99 ? '99+' : count}
        </span>
      ) : null}
    </span>
  )
}
