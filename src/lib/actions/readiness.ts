'use server'

import { revalidatePath } from 'next/cache'
import { after } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { staffCareerAccess } from '@/lib/career/access'
import { loadCareerConsent } from '@/lib/career/data'
import { removePreparation, savePreparation } from '@/lib/career/preparation'
import { canWriteCareDomain } from '@/lib/config/care'
import {
  ANSWER_MAX,
  CV_ASKED,
  CV_SEEN,
  FEEDBACK_MAX,
  INTERVIEW_QUESTIONS,
  questionTopic,
  WORKPLACE_TOPICS,
  workplaceTopic,
} from '@/lib/config/readiness'
import { ERROR_MESSAGES } from '@/lib/constants/error-messages'
import { tellClient } from '@/lib/notices/client'
import { getPortalResident } from '@/lib/portal-auth'
import { residentInWorld } from '@/lib/simulation/world'

const PAGE = '/portal/arbeit'
const TICKED: readonly string[] = [
  ...INTERVIEW_QUESTIONS.map(questionTopic),
  ...WORKPLACE_TOPICS.map(workplaceTopic),
]

/** The client ticks a topic off, with their practised answer, or takes it back. */
export async function practise(formData: FormData): Promise<void> {
  const me = await getPortalResident()
  if (!me) return
  const topic = String(formData.get('topic') ?? '')
  if (!TICKED.includes(topic)) return
  if (formData.get('undo')) await removePreparation(me.id, topic)
  else {
    const note = String(formData.get('note') ?? '')
      .trim()
      .slice(0, ANSWER_MAX)
    await savePreparation({ residentId: me.id, topic, note: note || null })
  }
  revalidatePath(PAGE)
}

/** «Bitte schaut meinen Lebenslauf an»: it is on the coach's list from now on. */
export async function askForCvLook(): Promise<void> {
  const me = await getPortalResident()
  if (!me) return
  // Asking somebody to look at what is hidden from them would wait for ever.
  if ((await loadCareerConsent(me.id))?.shareWithCoaches !== true) return
  await savePreparation({ residentId: me.id, topic: CV_ASKED })
  revalidatePath(PAGE)
  revalidatePath('/')
}

export interface FeedbackState {
  error?: string
  sent?: true
}

/** The coach's answer to a CV. The client reads it beside the CV, and is told. */
export async function sendCvFeedback(
  _previous: FeedbackState,
  formData: FormData,
): Promise<FeedbackState> {
  const staff = await getCurrentUser()
  if (!staff) return { error: ERROR_MESSAGES.NOT_AUTHENTICATED }
  const residentId = String(formData.get('residentId') ?? '')
  const note = String(formData.get('note') ?? '')
    .trim()
    .slice(0, FEEDBACK_MAX)
  if (!note) return { error: 'Bitte schreiben Sie, was Ihnen aufgefallen ist.' }
  if (!canWriteCareDomain(staff, 'JOB')) return { error: ERROR_MESSAGES.INSUFFICIENT_PERMISSIONS }
  if (!residentId || !(await residentInWorld(staff, residentId)))
    return { error: ERROR_MESSAGES.SAVE_ERROR }
  if (!staffCareerAccess(staff, await loadCareerConsent(residentId)).profile)
    return { error: ERROR_MESSAGES.INSUFFICIENT_PERMISSIONS }
  await savePreparation({ residentId, topic: CV_SEEN, note, byUserId: staff.id })
  after(() => tellClient(residentId, 'CV', residentId))
  revalidatePath(`/residents/${residentId}`)
  revalidatePath('/')
  return { sent: true }
}

/** Practised together: the coach ticks it for the client. */
export async function practisedTogether(residentId: string, topic: string): Promise<void> {
  const staff = await getCurrentUser()
  if (!staff || !canWriteCareDomain(staff, 'JOB') || !TICKED.includes(topic)) return
  if (!(await residentInWorld(staff, residentId))) return
  if (!staffCareerAccess(staff, await loadCareerConsent(residentId)).profile) return
  await savePreparation({ residentId, topic, byUserId: staff.id })
  revalidatePath(`/residents/${residentId}`)
}
