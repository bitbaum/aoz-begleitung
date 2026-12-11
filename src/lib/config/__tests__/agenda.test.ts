import { agendaHref } from '@/lib/config/agenda'

describe('old event and activity addresses land on the agenda', () => {
  it('sends /portal/events to the house facet', () => {
    expect(agendaHref('house')).toBe('/portal/agenda?where=house')
  })

  it('keeps the activity filters a link carried', () => {
    // The learning page links to the digital courses; the redirect must not
    // drop the category and show every activity instead.
    expect(agendaHref('city', { category: 'DIGITAL', lang: ['ar', 'fa'] })).toBe(
      '/portal/agenda?where=city&category=DIGITAL&lang=ar&lang=fa',
    )
  })

  it('never lets a stale where override the facet the old address meant', () => {
    expect(agendaHref('city', { where: 'house' })).toBe('/portal/agenda?where=city')
  })
})
