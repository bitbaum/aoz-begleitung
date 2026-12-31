import Link from '@/components/ui/Link'
import { desc, eq } from 'drizzle-orm'
import { SubmitButton } from '@/components/ui'
import { SectionHeader } from '@/components/ui/Page'
import type { AuthUser } from '@/lib/auth'
import { hasPermission } from '@/lib/auth/role-policy'
import { revokePresentationLink, createPresentationLink } from '@/lib/actions/office'
import { BRAND } from '@/lib/config/brand'
import { publicSiteUrl } from '@/lib/config/app-url'
import { presentationOf, presentationsFor } from '@/lib/config/presentations'
import { db, presentationLink } from '@/lib/db'
import { isSeller } from '@/lib/office/seller'
import { viewerWorld } from '@/lib/simulation/world'
import { formatDate } from '@/lib/utils'
import { CopyLink } from '@/components/ui/CopyLink'

/** The presentations, and who has been given one. */
export async function PresentationsScreen({
  viewer,
  made,
}: {
  viewer: AuthUser
  /** The link created just now. */
  made?: string | string[]
}) {
  const presentations = presentationsFor(await isSeller(viewer))
  const canSend = hasPermission(viewer, 'system:configure')
  const links = await db.query.presentationLink.findMany({
    where: eq(presentationLink.isSimulated, viewerWorld(viewer)),
    orderBy: [desc(presentationLink.createdAt)],
  })
  const live = links.filter((link) => link.revokedAt === null)

  const ready = canSend ? live.find((link) => link.id === made) : undefined
  const message = ready
    ? `Guten Tag\n\nHier ist, was ich für Sie zusammengestellt habe:\n${publicSiteUrl()}/praesentation/${ready.id}\n\nUnten auf der Seite können Sie direkt eine Frage stellen.\n\nFreundliche Grüsse\n${viewer.name}`
    : ''

  return (
    <div className="space-y-10">
      {ready && (
        <section className="card space-y-4" aria-labelledby="ready">
          <h2 id="ready" className="text-lg font-semibold text-ui-text">
            Bereit für {ready.recipient}
          </h2>
          <p className="whitespace-pre-line break-words text-ui-text">{message}</p>
          <div className="flex flex-wrap gap-2">
            <CopyLink url={message} label="Nachricht kopieren" text="Nachricht kopieren" />
            <a
              href={`mailto:?subject=${encodeURIComponent(BRAND.productName)}&body=${encodeURIComponent(message)}`}
              className="btn-outline"
            >
              Im Mailprogramm öffnen
            </a>
          </div>
        </section>
      )}
      <ul className="grid gap-4 sm:grid-cols-2">
        {presentations.map((presentation) => (
          <li key={presentation.id} className="card flex flex-col gap-4">
            <div className="flex-1">
              <h2 className="text-lg font-semibold text-ui-text">{presentation.name}</h2>
              <p className="mt-1 text-sm text-ui-muted">{presentation.audience}</p>
            </div>
            <Link
              href={`/praesentation/${presentation.id}`}
              className="btn-outline self-start"
              aria-label={`Ansehen: ${presentation.name}`}
            >
              Ansehen
            </Link>
          </li>
        ))}
      </ul>

      {canSend && (
        <section className="space-y-3">
          <SectionHeader
            title="Persönlichen Link erstellen"
            description="Der Name steht auf der ersten Seite. Sie sehen, ob die Präsentation geöffnet wurde."
          />
          <form
            action={createPresentationLink}
            className="card grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
          >
            <div>
              <label className="label" htmlFor="recipient">
                Für wen
              </label>
              <input
                id="recipient"
                name="recipient"
                required
                minLength={2}
                maxLength={120}
                autoComplete="off"
                placeholder="Person oder Organisation"
                className="input"
              />
            </div>
            <div>
              <label className="label" htmlFor="presentation">
                Präsentation
              </label>
              <select id="presentation" name="presentation" className="input">
                {presentations.map((presentation) => (
                  <option key={presentation.id} value={presentation.id}>
                    {presentation.name}
                  </option>
                ))}
              </select>
            </div>
            <SubmitButton>Erstellen</SubmitButton>
          </form>
        </section>
      )}

      {live.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-ui-text">Verschickt</h2>
          <ul className="sheet">
            {live.map((link) => (
              <li key={link.id} className="sheet-row flex-wrap">
                <span className="min-w-0 flex-1 basis-60">
                  <span className="block font-medium text-ui-text">{link.recipient}</span>
                  <span className="block text-sm text-ui-muted">
                    {presentationOf(link.presentation)?.name ?? link.presentation} ·{' '}
                    {link.lastOpenedAt
                      ? `${link.openedCount}× geöffnet, zuletzt am ${formatDate(link.lastOpenedAt)}`
                      : `noch nicht geöffnet, erstellt am ${formatDate(link.createdAt)}`}
                  </span>
                </span>
                {canSend && (
                  <span className="flex flex-wrap gap-2">
                    <CopyLink
                      url={`${publicSiteUrl()}/praesentation/${link.id}`}
                      label={`Link kopieren: ${link.recipient}`}
                    />
                    <form action={revokePresentationLink}>
                      <input type="hidden" name="id" value={link.id} />
                      <button
                        type="submit"
                        className="btn-ghost"
                        aria-label={`Sperren: ${link.recipient}`}
                      >
                        Sperren
                      </button>
                    </form>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
