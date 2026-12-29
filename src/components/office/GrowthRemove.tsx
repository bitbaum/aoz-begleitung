'use client'

import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { removePerson } from '@/lib/actions/growth'

/** Notes about a real person can always be taken out again. */
export function GrowthRemove({ id, name }: { id: string; name: string }) {
  return (
    <ConfirmDialog
      title={`${name} entfernen?`}
      message="Alle Nachrichten und Notizen zu dieser Person werden gelöscht. Das lässt sich nicht rückgängig machen."
      confirmLabel="Entfernen"
      variant="danger"
      onConfirm={() => removePerson(id)}
    >
      <button type="button" className="btn-ghost text-status-error-text">
        Entfernen
      </button>
    </ConfirmDialog>
  )
}
