/**
 * The portal agenda: house events («Im Haus») and published activities
 * («In Zürich») on one page, narrowed by the `where` facet.
 */
export const AGENDA_PATH = '/portal/agenda'

export const AGENDA_WHERE = ['house', 'city'] as const
export type AgendaWhere = (typeof AGENDA_WHERE)[number]

type SearchParams = Record<string, string | string[] | undefined>

/**
 * Where an old address lands: `/portal/events` → the house facet,
 * `/portal/activities?category=X` → the city facet with its filters kept,
 * so a bookmark or a link from another page still opens what it meant.
 */
export function agendaHref(where: AgendaWhere, params: SearchParams = {}): string {
  const query = new URLSearchParams()
  query.set('where', where)
  for (const [key, value] of Object.entries(params)) {
    if (key === 'where' || value === undefined) continue
    for (const one of Array.isArray(value) ? value : [value]) query.append(key, one)
  }
  return `${AGENDA_PATH}?${query.toString()}`
}
