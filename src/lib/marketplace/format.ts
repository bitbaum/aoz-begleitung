import { MARKETPLACE_CURRENCY } from '@/lib/config/marketplace'
import { APP_TIME_ZONE } from '@/lib/utils/local-time'

/** A whole-franc price in the reader's locale ("CHF 20", "20 CHF", "٢٠ CHF"). */
export function formatPriceChf(value: number, intlTag: string): string {
  return new Intl.NumberFormat(intlTag, {
    style: 'currency',
    currency: MARKETPLACE_CURRENCY,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value)
}

/** A calendar date in the reader's locale, on the Zurich calendar. */
export function formatBoardDate(date: Date, intlTag: string): string {
  return new Intl.DateTimeFormat(intlTag, {
    day: 'numeric',
    month: 'short',
    timeZone: APP_TIME_ZONE,
  }).format(date)
}
