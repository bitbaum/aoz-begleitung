import type { Translator } from '@/lib/i18n'
import { formatRappenIn } from './money'

/**
 * The reader's shared-expenses balance as one sentence: "Sie schulden noch
 * Geld: CHF 0.50." It used to be a status chip — uppercase, letter-spaced,
 * monospace — which turned a small amount into "SIE SCHULDEN NOCH GELD CHF
 * 0.50" (live review, 2026-12-08). The lead phrase is the dictionary's own;
 * the amount is formatted in the reader's locale.
 */
export function balanceSentence(myBalance: number, t: Translator, intlTag: string): string {
  if (myBalance === 0) return `${t('expenses.balanceSettled')}.`
  const amount = formatRappenIn(Math.abs(myBalance), intlTag)
  return myBalance > 0
    ? `${t('expenses.balancePositive')}: ${amount}.`
    : `${t('expenses.balanceNegative')}: ${amount}.`
}
