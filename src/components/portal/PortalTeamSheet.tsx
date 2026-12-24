import { SheetLink } from '@/components/ui/Sheet'
import { HELPER_ROLE_LABEL_KEYS } from '@/components/portal/PortalWhoHelps'
import type { CareSeat } from '@/lib/actions/care'
import type { Translator } from '@/lib/i18n'

/**
 * The people responsible for this client, each a door to their profile and
 * from there to a message. An empty seat is not listed: «nobody» helps no one.
 */
export function PortalTeamSheet({ seats, t }: { seats: CareSeat[]; t: Translator }) {
  const filled = seats.filter((seat) => seat.staffId && seat.staffName)
  return (
    <section aria-labelledby="team-sheet">
      <h2 id="team-sheet" className="mb-3 text-lg font-semibold text-ui-text">
        {t('care.title')}
      </h2>
      {filled.length === 0 ? (
        <p className="card text-sm text-ui-muted">{t('care.empty')}</p>
      ) : (
        <div className="sheet">
          {filled.map((seat) => (
            <SheetLink
              key={seat.role}
              href={`/portal/team/${encodeURIComponent(seat.staffId!)}`}
              leading={
                <span className="avatar" aria-hidden="true">
                  {seat
                    .staffName!.split(/\s+/)
                    .slice(0, 2)
                    .map((part) => part[0])
                    .join('')}
                </span>
              }
              title={seat.staffName}
              detail={t(HELPER_ROLE_LABEL_KEYS[seat.role])}
            />
          ))}
        </div>
      )}
    </section>
  )
}
