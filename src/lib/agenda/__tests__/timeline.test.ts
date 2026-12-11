import { agendaTimeline, zurichDayKey } from '@/lib/agenda/timeline'

const now = new Date('2026-12-08T10:00:00Z')
const house = (id: string, iso: string) => ({ id, startsAt: new Date(iso) })
const city = (id: string, iso: string | null) => ({ id, startsAt: iso ? new Date(iso) : null })

describe('the agenda as one chronological list', () => {
  it('interleaves house events and dated activities by when they happen', () => {
    const { dated } = agendaTimeline(
      [house('h1', '2026-12-10T18:00:00Z'), house('h2', '2026-12-08T19:00:00Z')],
      [city('c1', '2026-12-09T09:00:00Z')],
      now,
    )
    expect(dated.map((entry) => entry.item.id)).toEqual(['h2', 'c1', 'h1'])
  })

  it('puts the house first when both happen at the same moment', () => {
    const { dated } = agendaTimeline(
      [house('h', '2026-12-09T09:00:00Z')],
      [city('c', '2026-12-09T09:00:00Z')],
      now,
    )
    expect(dated.map((entry) => entry.kind)).toEqual(['house', 'city'])
  })

  it('keeps an activity starting earlier today in the dated list', () => {
    const { dated } = agendaTimeline([], [city('c', '2026-12-08T07:00:00Z')], now)
    expect(dated).toHaveLength(1)
  })

  it('files undated and already-running activities as ongoing, after the dated list', () => {
    const { dated, ongoing } = agendaTimeline(
      [],
      [city('weekly', null), city('course', '2026-11-01T09:00:00Z')],
      now,
    )
    expect(dated).toEqual([])
    expect(ongoing.map((item) => item.id)).toEqual(['weekly', 'course'])
  })

  it('names the Zurich day, not the UTC one', () => {
    // 23:30 UTC on the 8th is already the 9th in Zurich.
    expect(zurichDayKey(new Date('2026-12-08T23:30:00Z'))).toBe('2026-12-09')
  })
})
