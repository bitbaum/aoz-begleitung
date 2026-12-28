'use server'

import { STAFF_LANGUAGE } from '@/lib/config/staff-language'
import { and, eq, inArray, isNull } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { after } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { canWriteCareDomain } from '@/lib/config/care'
import { GOALS, GOAL_IDS } from '@/lib/config/goals'
import { ERROR_MESSAGES } from '@/lib/constants/error-messages'
import { clientGoal, db } from '@/lib/db'
import { createTranslator } from '@/lib/i18n'
import { tellClient } from '@/lib/notices/client'
import { getPortalResident } from '@/lib/portal-auth'
import { residentInWorld } from '@/lib/simulation/world'

type Answer = { success: boolean; error?: string; message?: string }

/** The client's choice, as a whole: what is ticked stays or is new, the rest goes. */
export async function saveMyGoals(formData: FormData): Promise<Answer> {
  const me = await getPortalResident()
  if (!me) return { success: false }
  const ticked = new Set(formData.getAll('goal').map(String))
  const chosen = GOAL_IDS.filter((id) => ticked.has(id))
  const dropped = GOAL_IDS.filter((id) => !ticked.has(id))

  await db.transaction(async (tx) => {
    if (dropped.length > 0) {
      await tx
        .delete(clientGoal)
        .where(and(eq(clientGoal.residentId, me.id), inArray(clientGoal.goal, dropped)))
    }
    if (chosen.length > 0) {
      await tx
        .insert(clientGoal)
        .values(chosen.map((goal) => ({ residentId: me.id, goal })))
        .onConflictDoNothing({ target: [clientGoal.residentId, clientGoal.goal] })
    }
  })
  revalidatePath('/portal')
  revalidatePath('/')
  return { success: true }
}

/** «Ich kümmere mich»: from now on the client sees who helps with this goal. */
export async function takeGoal(formData: FormData): Promise<Answer> {
  const staff = await getCurrentUser()
  if (!staff) return { success: false, error: ERROR_MESSAGES.NOT_AUTHENTICATED }
  const goal = await db.query.clientGoal.findFirst({
    where: eq(clientGoal.id, String(formData.get('id') ?? '')),
    columns: { id: true, residentId: true, goal: true },
  })
  if (!goal || !(await residentInWorld(staff, goal.residentId))) {
    return { success: false, error: ERROR_MESSAGES.SAVE_ERROR }
  }
  if (!canWriteCareDomain(staff, GOALS[goal.goal].seat)) {
    return { success: false, error: ERROR_MESSAGES.INSUFFICIENT_PERMISSIONS }
  }
  const [taken] = await db
    .update(clientGoal)
    .set({ takenById: staff.id, takenAt: new Date() })
    .where(and(eq(clientGoal.id, goal.id), isNull(clientGoal.takenById)))
    .returning({ id: clientGoal.id })
  if (taken) after(() => tellClient(goal.residentId, 'GOAL', goal.id))
  revalidatePath(`/residents/${goal.residentId}`)
  revalidatePath('/')
  return {
    success: true,
    message: `${createTranslator(STAFF_LANGUAGE)(GOALS[goal.goal].labelKey)}: übernommen.`,
  }
}
