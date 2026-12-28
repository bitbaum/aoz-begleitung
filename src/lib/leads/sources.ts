/**
 * Public lists of open jobs, read once a day. An employer's sitemap is made to
 * be read by machines; its addresses carry the job title. Nothing else is
 * opened, and the advertisement itself stays where it is, one link away.
 *
 * Which lists there are belongs to the region (`config/regions/`). Boards that
 * forbid automatic reading are not on it; their jobs come in by a coach
 * pasting the e-mail of a job alert (`read-pasted.ts`).
 */
import type { JobSource } from '@/lib/config/regions/types'

export interface Lead {
  externalId: string
  title: string
  organisation: string
  location: string | null
  url: string | null
}

export const TITLE_MAX = 160
/** A list longer than this is not what we think it is. */
const LIST_MAX = 5000
const WAIT_MS = 20_000

/** `…/job/G%C3%A4rtnerin-Garten-und-Landschaftsbau/1377738157/` → its title and number. */
export function leadsOfSitemap(xml: string, source: JobSource): Lead[] {
  const seen = new Set<string>()
  return [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].slice(0, LIST_MAX).flatMap(([, loc]) => {
    const url = loc.replaceAll('&amp;', '&')
    if (!url.startsWith(source.jobPrefix)) return []
    const [slug, id] = url.slice(source.jobPrefix.length).split('/')
    const title = titleOfSlug(slug ?? '')
    if (!title || !id || seen.has(id)) return []
    seen.add(id)
    return [
      { externalId: id, title, organisation: source.employer, location: source.place, url },
    ]
  })
}

function titleOfSlug(slug: string): string {
  try {
    return decodeURIComponent(slug)
      .replaceAll('-', ' ')
      .replace(/(\d+) (\d+) ?%?(?=[ )]|$)/g, '$1–$2 %')
      .replace(/\s+/g, ' ')
      .replace(/\s+\)/g, ')')
      .trim()
      .slice(0, TITLE_MAX)
  } catch {
    return ''
  }
}

export async function readSource(source: JobSource): Promise<Lead[]> {
  const response = await fetch(source.sitemap, {
    signal: AbortSignal.timeout(WAIT_MS),
    headers: { accept: 'application/xml' },
    cache: 'no-store',
  })
  if (!response.ok) throw new Error(`${source.id} answered ${response.status}`)
  return leadsOfSitemap(await response.text(), source)
}
