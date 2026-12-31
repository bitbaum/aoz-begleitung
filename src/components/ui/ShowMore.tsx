import Link from '@/components/ui/Link'

/** Rows a long list opens with, and how many each «Mehr anzeigen» adds. */
export const LIST_PAGE = 30

/** How many rows the address asks for: `?show=60`, never less than a page. */
export function shownRows(params: Record<string, string | string[] | undefined>): number {
  const raw = Array.isArray(params.show) ? params.show[0] : params.show
  const wanted = Number(raw)
  return Number.isInteger(wanted) && wanted > LIST_PAGE ? wanted : LIST_PAGE
}

/**
 * The end of a long list: how much is shown, and the next stretch one tap
 * away. A link, so it works without JavaScript and survives «Zurück».
 */
export function ShowMore({
  path,
  params,
  shown,
  total,
}: {
  path: string
  params: Record<string, string | string[] | undefined>
  shown: number
  total: number
}) {
  if (shown >= total) return null
  const next = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (key === 'show' || value === undefined) continue
    for (const one of Array.isArray(value) ? value : [value]) next.append(key, one)
  }
  next.set('show', String(shown + LIST_PAGE))
  return (
    <div className="mt-4 flex flex-col items-center gap-2">
      <p className="text-sm text-ui-muted">
        {shown} von {total}
      </p>
      <Link href={`${path}?${next}`} scroll={false} className="btn-outline">
        Mehr anzeigen
      </Link>
    </div>
  )
}
