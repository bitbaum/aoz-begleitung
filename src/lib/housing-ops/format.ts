import { APP_TIME_ZONE, formatZurichDateTime, toDatetimeLocalInput } from '@/lib/utils/local-time'

/** "12. Dez. 2026, 09:00 – 11:00" (same day) or both ends in full. */
export function formatWindow(from: Date, until: Date, locale = 'de-CH'): string {
  const start = formatZurichDateTime(from, locale)
  const sameDay =
    toDatetimeLocalInput(from).slice(0, 10) === toDatetimeLocalInput(until).slice(0, 10)
  const end = sameDay
    ? new Intl.DateTimeFormat(locale, {
        timeZone: APP_TIME_ZONE,
        timeStyle: 'short',
      }).format(until)
    : formatZurichDateTime(until, locale)
  return `${start} – ${end}`
}
