import Link from 'next/link'
import type { ClientPermitLetter } from '@/lib/config/work-permits'
import type { Translator } from '@/lib/i18n'
import { permitLetterLabel } from '@/lib/i18n/opportunity-labels'

/**
 * The permit is entered ONCE, under «Meine Unterlagen». The board reads it and
 * never asks again: this line says what it read and where to change it.
 */
export function PermitLine({ letter, t }: { letter: ClientPermitLetter | null; t: Translator }) {
  return (
    <p className="mb-3 flex flex-wrap items-center gap-x-2 text-sm text-ui-muted">
      <span>
        {letter
          ? `${t('board.permitTitle')}: ${permitLetterLabel(t, letter)}`
          : t('board.permitMissing')}
      </span>
      <Link
        href="/portal/unterlagen"
        className="inline-flex min-h-[44px] items-center text-action hover:underline"
      >
        {t(letter ? 'board.permitChange' : 'board.permitAdd')}
      </Link>
    </p>
  )
}
