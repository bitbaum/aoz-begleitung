'use client'

import { UrlFeedbackToast } from '@/components/ui/UrlFeedbackToast'
import { useT } from '@/lib/i18n/LocaleProvider'

/** Portal-wide URL feedback — errors from redirects and success after chore create. */
export function PortalUrlFeedback() {
  const t = useT()

  return (
    <UrlFeedbackToast
      success={[{ param: 'created', message: t('chores.okCreated') }]}
      errors={[{ code: 'account_not_found', message: t('error.accountNotFound') }]}
    />
  )
}
