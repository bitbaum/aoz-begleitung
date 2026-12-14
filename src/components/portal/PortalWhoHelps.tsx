import Link from 'next/link'
import { MessageSquare } from 'lucide-react'
import type { MessageKey, Translator } from '@/lib/i18n'
import { helpersFor, type HelperRole, type WhoHelpsArea } from '@/lib/config/who-helps'
import { loadMyHelpers } from '@/lib/portal/who-helps'

export const HELPER_ROLE_LABEL_KEYS: Record<HelperRole, MessageKey> = {
  HOUSING: 'care.housing',
  SOCIAL: 'care.social',
  JOB: 'care.job',
  VOLUNTEERING: 'care.volunteering',
  PROPERTY: 'whoHelps.property',
}

/** Where «Schreiben» goes: the one thread, addressed to this person. */
export function messageToHref(staffId: string): string {
  return `/portal/messages?an=${encodeURIComponent(staffId)}`
}

/**
 * «Wer hilft»: the people on my team for this part of life, each one tap
 * from a message. The mapping is `config/who-helps.ts`.
 */
export async function PortalWhoHelps({ area, t }: { area: WhoHelpsArea; t: Translator }) {
  const inputs = await loadMyHelpers()
  if (!inputs) return null
  const helpers = helpersFor(area, inputs)

  return (
    <section className="card" aria-labelledby={`who-helps-${area}`}>
      <h2 id={`who-helps-${area}`} className="text-lg font-semibold text-ui-text">
        {t('whoHelps.title')}
      </h2>
      {helpers.length === 0 ? (
        <p className="mt-2 text-sm text-ui-muted">
          {t('whoHelps.empty')}{' '}
          {/* Underlined at rest: inside muted text, colour alone does not mark
              a link (axe link-in-text-block, WCAG 1.4.1). */}
          <Link
            href="/portal/messages"
            className="text-brand-primary underline underline-offset-2 hover:no-underline"
          >
            {t('nav.messages')}
          </Link>
        </p>
      ) : (
        <ul className="mt-2 divide-y divide-ui-border">
          {helpers.map((helper) => (
            <li key={helper.staffId} className="flex flex-wrap items-center gap-3 py-2">
              <div className="min-w-0 flex-1">
                {/* The name opens their own profile — words, languages, when to reach them. */}
                <Link
                  href={`/portal/team/${encodeURIComponent(helper.staffId)}`}
                  className="font-medium text-brand-primary hover:underline"
                >
                  {helper.name}
                </Link>
                <p className="text-sm text-ui-muted">
                  {helper.roles.map((role) => t(HELPER_ROLE_LABEL_KEYS[role])).join(' · ')}
                </p>
              </div>
              <Link
                href={messageToHref(helper.staffId)}
                className="btn-outline min-h-[44px] inline-flex items-center gap-2"
              >
                <MessageSquare className="h-4 w-4" aria-hidden="true" />
                {t('whoHelps.write')}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
