'use client'

import { useState, useTransition } from 'react'
import { setMyMailList } from '@/lib/actions/mail-lists'
import { useT } from '@/lib/i18n/LocaleProvider'
import type { RESIDENT_LISTS } from '@/lib/notifications/lists'

type MailList = (typeof RESIDENT_LISTS)[number]

/** Which mails I get: one switch per list, saved at once. */
export function MailListSwitches({ lists }: { lists: { id: MailList; on: boolean }[] }) {
  const t = useT()
  const [state, setState] = useState(() => new Map(lists.map((list) => [list.id, list.on])))
  const [failed, setFailed] = useState(false)
  const [pending, start] = useTransition()

  const flip = (id: MailList, on: boolean) =>
    start(async () => {
      const result = await setMyMailList(id, on)
      setFailed(!result.success)
      if (result.success) setState((before) => new Map(before).set(id, on))
    })

  return (
    <div className="space-y-3">
      <ul className="divide-y divide-ui-border">
        {lists.map(({ id }) => {
          const on = state.get(id) ?? true
          const name = t(`profile.mail.list.${id}`)
          return (
            <li key={id} className="flex items-center justify-between gap-4 py-2">
              <span className="min-w-0">
                <span className="block text-ui-text">{name}</span>
                <span className="block text-sm text-ui-muted">
                  {t(on ? 'profile.mail.on' : 'profile.mail.off')}
                </span>
              </span>
              <button
                type="button"
                className="btn-outline shrink-0"
                disabled={pending}
                aria-label={`${name}: ${t(on ? 'profile.mail.turnOff' : 'profile.mail.turnOn')}`}
                onClick={() => flip(id, !on)}
              >
                {t(on ? 'profile.mail.turnOff' : 'profile.mail.turnOn')}
              </button>
            </li>
          )
        })}
      </ul>
      {failed && (
        <p role="alert" className="alert-error">
          {t('profile.mail.failed')}
        </p>
      )}
    </div>
  )
}
