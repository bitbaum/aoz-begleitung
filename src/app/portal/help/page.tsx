import { Glyph } from '@/components/ui/Glyph'
import type { Metadata } from 'next'
import clsx from 'clsx'
import { ChevronDown } from 'lucide-react'
import { PageHeader, PageShell } from '@/components/ui/Page'
import { SheetLink } from '@/components/ui/Sheet'
import type { GlyphName } from '@/lib/config/glyphs'
import { getRequestTranslator } from '@/lib/i18n/request'
import { contactChannels, emergencyContact } from '@/lib/i18n/org-contact'
import type { MessageKey } from '@/lib/i18n'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getRequestTranslator()
  return { title: t('nav.help') }
}
const FAQ_KEYS: { q: MessageKey; a: MessageKey }[] = [
  { q: 'help.faq.placement.q', a: 'help.faq.placement.a' },
  { q: 'help.faq.preferences.q', a: 'help.faq.preferences.a' },
  { q: 'help.faq.conflict.q', a: 'help.faq.conflict.a' },
  { q: 'help.faq.transfer.q', a: 'help.faq.transfer.a' },
  { q: 'help.faq.privacy.q', a: 'help.faq.privacy.a' },
]

export default async function PortalHelpPage() {
  const { t } = await getRequestTranslator()
  const emergency = emergencyContact(t)

  return (
    <PageShell>
      <PageHeader title={t('help.title')} backHref="/portal" backLabel={t('action.back')} />

      {/* Danger first, and every number is one tap from a call. */}
      <section aria-labelledby="help-emergency">
        <h2 id="help-emergency" className="mb-3 text-lg font-semibold text-ui-text">
          {t('help.emergencyTitle')}
        </h2>
        <div className="sheet">
          {emergency.numbers.map((entry) => (
            <PhoneRow key={entry.number} {...entry} urgent />
          ))}
        </div>
      </section>

      <section aria-labelledby="help-contact">
        <h2 id="help-contact" className="mb-3 text-lg font-semibold text-ui-text">
          {t('help.contactTitle')}
        </h2>
        <div className="sheet">
          {contactChannels(t).map((c) =>
            c.href ? (
              <PhoneRow
                key={c.id}
                href={c.href}
                icon={c.icon}
                label={c.label}
                number={c.value}
                note={c.sublabel}
              />
            ) : (
              <div key={c.id} className="flex items-start gap-3 px-4 py-3.5">
                <span className="icon-container shrink-0" aria-hidden="true">
                  <Glyph name={c.icon} className="h-5 w-5" />
                </span>
                <div>
                  <p className="font-medium text-ui-text">{c.value}</p>
                  <p className="text-sm text-ui-muted">{c.label}</p>
                  {c.sublabel && <p className="text-sm text-ui-muted">{c.sublabel}</p>}
                </div>
              </div>
            ),
          )}
          <SheetLink
            href="/portal/report"
            leading={
              <span className="icon-container shrink-0" aria-hidden="true">
                <Glyph name="megaphone" className="h-5 w-5" />
              </span>
            }
            title={t('help.link.report')}
            detail={t('report.subtitle')}
          />
          <SheetLink
            href="/portal/rules"
            leading={
              <span className="icon-container shrink-0" aria-hidden="true">
                <Glyph name="clipboard" className="h-5 w-5" />
              </span>
            }
            title={t('help.link.rules')}
          />
        </div>
      </section>

      <section aria-labelledby="help-faq">
        <h2 id="help-faq" className="mb-3 text-lg font-semibold text-ui-text">
          {t('help.faqTitle')}
        </h2>
        <div className="sheet">
          {FAQ_KEYS.map((faq) => (
            <FAQItem key={faq.q} question={t(faq.q)} answer={t(faq.a)} />
          ))}
        </div>
      </section>
    </PageShell>
  )
}

function FAQItem({ question, answer }: { question: string; answer: string }) {
  return (
    <details className="group">
      <summary className="flex min-h-[56px] cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 font-medium text-ui-text hover:bg-ui-subtle [&::-webkit-details-marker]:hidden">
        {question}
        <ChevronDown
          className="h-4 w-4 shrink-0 text-ui-muted transition-transform group-open:rotate-180"
          aria-hidden="true"
        />
      </summary>
      <p className="px-4 pb-4 text-sm leading-relaxed text-ui-muted">{answer}</p>
    </details>
  )
}

/** A number or an address you can tap. */
function PhoneRow({
  href,
  icon,
  label,
  number,
  note,
  urgent = false,
}: {
  href: string
  icon: GlyphName
  label: string
  number: string
  note?: string
  urgent?: boolean
}) {
  return (
    <a href={href} className="sheet-row">
      <span
        className={clsx(
          'icon-container shrink-0',
          urgent && 'bg-status-error/10 text-status-error-text',
        )}
        aria-hidden="true"
      >
        <Glyph name={icon} className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span
          className="block break-words text-lg font-semibold leading-snug text-ui-text"
          dir="ltr"
        >
          {number}
        </span>{' '}
        <span className="block text-sm leading-snug text-ui-muted">{label}</span>{' '}
        {note && <span className="block text-sm leading-snug text-ui-muted">{note}</span>}
      </span>
    </a>
  )
}
