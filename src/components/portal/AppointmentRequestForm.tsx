'use client'

import type { ReactNode } from 'react'
import { AnswerForm } from '@/components/ui/AnswerForm'
import { requestAppointment, type RequestProblem } from '@/lib/actions/care'

/** The client's request for a meeting, with its answer said in their language. */
export function AppointmentRequestForm({
  sent,
  problems,
  children,
}: {
  sent: string
  problems: Record<RequestProblem, string>
  children: ReactNode
}) {
  return (
    <AnswerForm
      className="mt-3 space-y-3"
      done={sent}
      resetOnDone
      action={async (formData) => {
        const result = await requestAppointment(formData)
        return result.success ? result : { success: false, error: problems[result.problem] }
      }}
    >
      {children}
    </AnswerForm>
  )
}
