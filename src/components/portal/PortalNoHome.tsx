import type { Translator } from '@/lib/i18n'
import { PageHeader } from '@/components/ui/Page'
import { PortalWhoHelps } from './PortalWhoHelps'

/**
 * A page about the flat, opened by somebody who has none yet.
 *
 * It says so in the page's own words and puts the people to write to right
 * below: a sentence alone is a wall, and the menu offered this page.
 */
export function PortalNoHome({
  title,
  message,
  t,
}: {
  title: string
  message: string
  t: Translator
}) {
  return (
    <div className="space-y-6">
      <PageHeader
        title={title}
        description={message}
        backHref="/portal"
        backLabel={t('action.back')}
      />
      <PortalWhoHelps area="living" t={t} />
    </div>
  )
}
