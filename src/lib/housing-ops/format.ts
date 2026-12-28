import { STAFF_INTL } from '@/lib/config/staff-language'
import { APP_TIME_ZONE } from '@/lib/utils/local-time'

/**
 * A visit window in words, in the reader's locale and Zurich time:
 * "Do., 10. Dez. 2026, 10:00–11:00 Uhr" on one day, both ends in full across
 * two. `formatRange` drops what the two ends share, so a same-day window
 * names its day once.
 *
 * It was "10.12.2026, 10:00 – 11:00" — digits only, which a reader has to
 * decode into a weekday before they know whether they need to be home
 * (2026-12-08). Always the Gregorian calendar: the visit is in Zurich, and
 * `fa` would otherwise print the Solar Hijri date.
 */
export function formatWindow(from: Date, until: Date, locale = STAFF_INTL): string {
  return new Intl.DateTimeFormat(locale, {
    timeZone: APP_TIME_ZONE,
    calendar: 'gregory',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).formatRange(from, until)
}
