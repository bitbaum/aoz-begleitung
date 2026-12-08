import Link from 'next/link'
import { getRequestTranslator } from '@/lib/i18n/request'
import { LOCALES } from '@/lib/i18n/locales'
import { balanceSentence } from '@/lib/expenses/balance-sentence'

/** Dashboard widget: my net balance in the shared-expenses ledger, as a sentence. */
export async function PortalExpensesCard({ myBalance }: { myBalance: number }) {
  const { t, locale } = await getRequestTranslator()
  const text = balanceSentence(myBalance, t, LOCALES[locale].intlTag)

  return (
    <div className="card">
      <div className="flex items-center justify-between mb-2">
        <h2 className="text-lg font-semibold text-ui-text">{t('expenses.dashboardTitle')}</h2>
        <Link
          href="/portal/expenses"
          className="inline-flex items-center min-h-[44px] px-1 text-sm text-brand-primary hover:underline"
        >
          {t('expenses.dashboardCta')}
        </Link>
      </div>
      <p className="text-sm text-ui-text">{text}</p>
    </div>
  )
}
