'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { requireStaffAuth, requirePermission } from '@/lib/auth'
// The activity catalogue is shared REAL reference data: read in both worlds,
// written only by real staff. @see lib/simulation/world.ts
import { assertRealWorldWriter } from '@/lib/simulation/world'
import { logAudit } from '@/lib/audit'
import { logger } from '@/lib/logger'
import { ActivityInputSchema, ActivityUpdateSchema, validateFormData } from '@/lib/validation'
import type { ActivityStatus } from '@/lib/config/activities'
import { tellClient } from '@/lib/notices/client'
import {
  createActivityRecord,
  getActivityById,
  setActivityStatus,
  updateActivityRecord,
} from '@/lib/data/activities'

const ACTIVITY_PATHS = ['/activities', '/portal', '/portal/agenda']

function revalidateActivityPaths(activityId?: string) {
  ACTIVITY_PATHS.forEach((path) => revalidatePath(path))
  if (activityId) {
    revalidatePath(`/activities/${activityId}/edit`)
  }
}

/**
 * A client's suggestion is answered the moment it stops being a draft, however
 * staff did that. Read before the change; later edits are no news to them.
 */
async function openSuggestionBy(activityId: string): Promise<string | null> {
  const before = await getActivityById(activityId)
  return before?.status === 'DRAFT' ? before.suggestedByResidentId : null
}

function answerSuggestion(suggester: string | null, activityId: string, status: ActivityStatus) {
  if (suggester && status !== 'DRAFT') {
    after(() => tellClient(suggester, 'SUGGESTION', activityId))
  }
}

function normalizeActivityData<
  T extends {
    costNote?: string | null
    location?: string | null
    website?: string | null
    phone?: string | null
    schedule?: string | null
    town?: string | null
  },
>(data: T) {
  return {
    ...data,
    town: data.town ?? null,
    costNote: data.costNote ?? null,
    location: data.location ?? null,
    website: data.website ?? null,
    phone: data.phone ?? null,
    schedule: data.schedule ?? null,
  }
}

export async function createActivity(formData: FormData): Promise<void> {
  const user = await requirePermission('activities:write')
  assertRealWorldWriter(user)
  const data = validateFormData(ActivityInputSchema, formData)

  let activity
  try {
    activity = await createActivityRecord({
      ...normalizeActivityData(data),
      userId: user.id,
    })

    await logAudit({
      action: 'CREATE',
      entity: 'ACTIVITY',
      entityId: activity.id,
      userId: user.id,
      changes: { title: data.title, status: data.status, category: data.category },
    })
  } catch (error) {
    logger.errorWithCause('Failed to create activity', error, { title: data.title })
    throw new Error('Aktivität konnte nicht erstellt werden')
  }

  revalidateActivityPaths(activity.id)
  redirect('/activities')
}

export async function updateActivity(formData: FormData): Promise<void> {
  const user = await requirePermission('activities:write')
  assertRealWorldWriter(user)
  const data = validateFormData(ActivityUpdateSchema, formData)
  const { id, ...updateData } = data

  let suggester: string | null = null
  try {
    suggester = await openSuggestionBy(id)
    await updateActivityRecord(id, {
      ...normalizeActivityData(updateData),
      userId: user.id,
    })

    await logAudit({
      action: 'UPDATE',
      entity: 'ACTIVITY',
      entityId: id,
      userId: user.id,
      changes: updateData,
    })
  } catch (error) {
    logger.errorWithCause('Failed to update activity', error, { activityId: id })
    throw new Error('Aktivität konnte nicht aktualisiert werden')
  }

  answerSuggestion(suggester, id, updateData.status)
  revalidateActivityPaths(id)
  redirect('/activities')
}

export async function publishActivity(activityId: string): Promise<void> {
  const user = await requirePermission('activities:write')
  assertRealWorldWriter(user)
  let suggester: string | null = null
  try {
    suggester = await openSuggestionBy(activityId)
    await setActivityStatus(activityId, 'PUBLISHED', user.id)

    await logAudit({
      action: 'UPDATE',
      entity: 'ACTIVITY',
      entityId: activityId,
      userId: user.id,
      changes: { status: 'PUBLISHED' },
    })
  } catch (error) {
    logger.errorWithCause('Failed to publish activity', error, { activityId })
    throw new Error('Aktivität konnte nicht veröffentlicht werden')
  }

  // Outside the try: redirect() works by throwing, and was reported as a failure.
  answerSuggestion(suggester, activityId, 'PUBLISHED')
  revalidateActivityPaths(activityId)
  redirect('/activities')
}

export async function archiveActivity(activityId: string): Promise<void> {
  const user = await requirePermission('activities:write')
  assertRealWorldWriter(user)
  let suggester: string | null = null
  try {
    suggester = await openSuggestionBy(activityId)
    await setActivityStatus(activityId, 'ARCHIVED', user.id)

    await logAudit({
      action: 'ARCHIVE',
      entity: 'ACTIVITY',
      entityId: activityId,
      userId: user.id,
      changes: { status: 'ARCHIVED', highlight: false },
    })
  } catch (error) {
    logger.errorWithCause('Failed to archive activity', error, { activityId })
    throw new Error('Aktivität konnte nicht archiviert werden')
  }

  // Outside the try: redirect() works by throwing, and was reported as a failure.
  answerSuggestion(suggester, activityId, 'ARCHIVED')
  revalidateActivityPaths(activityId)
  redirect('/activities')
}
