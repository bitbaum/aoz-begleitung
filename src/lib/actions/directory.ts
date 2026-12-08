'use server'

import { eq } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { requirePermission } from '@/lib/auth'
import { logAudit } from '@/lib/audit'
import { db, directoryEntry } from '@/lib/db'
import { parseDirectoryEntryInput } from '@/lib/directory/entries'
import { logger } from '@/lib/logger'
import { assertRealWorldWriter } from '@/lib/simulation/world'

/**
 * Maintaining the directory (B12). Staff only — `directory:write`.
 *
 * A wrong phone number is fixed here once, for everyone: every client fact
 * that points at the entry shows the corrected number on its next save.
 *
 * Two worlds: the directory is SHARED REAL reference data. A /demo persona
 * reads it (their simulated clients' facts may point at real entries) but
 * never writes it — one shared access code must not be able to change the
 * phone number real clients call. Hence `assertRealWorldWriter` on every write.
 */

export interface DirectoryFormState {
  ok?: boolean
  error?: string
  fieldErrors?: Record<string, string[]>
}

const PATHS = ['/directory', '/portal/directory', '/portal/unterlagen']

function text(formData: FormData, key: string): string | undefined {
  const value = formData.get(key)
  return typeof value === 'string' ? value : undefined
}

export async function saveDirectoryEntry(
  _prev: DirectoryFormState,
  formData: FormData,
): Promise<DirectoryFormState> {
  const user = await requirePermission('directory:write')
  assertRealWorldWriter(user)
  const parsed = parseDirectoryEntryInput({
    kind: text(formData, 'kind') ?? '',
    name: text(formData, 'name') ?? '',
    address: text(formData, 'address'),
    town: text(formData, 'town'),
    phone: text(formData, 'phone'),
    email: text(formData, 'email'),
    website: text(formData, 'website'),
    openingHours: text(formData, 'openingHours'),
    staffNote: text(formData, 'staffNote'),
    languages: formData.getAll('languages').map(String),
    attributes: formData.getAll('attributes').map(String),
  })
  if (!parsed.ok) {
    return {
      ok: false,
      error: 'Bitte die markierten Felder prüfen.',
      fieldErrors: parsed.fieldErrors,
    }
  }
  const id = text(formData, 'id') || undefined
  try {
    if (id) {
      await db
        .update(directoryEntry)
        .set({ ...parsed.value, updatedByUserId: user.id })
        .where(eq(directoryEntry.id, id))
    } else {
      await db
        .insert(directoryEntry)
        .values({ ...parsed.value, createdByUserId: user.id, updatedByUserId: user.id })
    }
  } catch (error) {
    logger.errorWithCause('Saving directory entry failed', error, { id })
    return { ok: false, error: 'Speichern fehlgeschlagen. Bitte erneut versuchen.' }
  }
  await logAudit({
    action: id ? 'UPDATE' : 'CREATE',
    entity: 'DIRECTORY_ENTRY',
    entityId: id ?? parsed.value.name,
    userId: user.id,
    changes: { kind: parsed.value.kind, name: parsed.value.name },
  })
  PATHS.forEach((path) => revalidatePath(path))
  return { ok: true }
}

/** Retire or restore. Never deleted: client facts may point at it. */
export async function setDirectoryEntryActive(id: string, active: boolean): Promise<void> {
  const user = await requirePermission('directory:write')
  assertRealWorldWriter(user)
  await db
    .update(directoryEntry)
    .set({ active, updatedByUserId: user.id })
    .where(eq(directoryEntry.id, id))
  await logAudit({
    action: active ? 'RESTORE' : 'ARCHIVE',
    entity: 'DIRECTORY_ENTRY',
    entityId: id,
    userId: user.id,
  })
  PATHS.forEach((path) => revalidatePath(path))
}
