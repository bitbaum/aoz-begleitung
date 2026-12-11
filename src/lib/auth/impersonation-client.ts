import { IMPERSONATION_LABELS } from './impersonation'
import type { Colleague } from './view-switcher'

/**
 * Browser-side calls to /api/auth/impersonate, shared by the view switcher,
 * the banner and the team roster so the three never drift. Each returns an
 * error sentence (or null) and leaves navigation to the caller: after a
 * successful change the caller MUST hard-navigate, because every server
 * component on the page was rendered for the old identity.
 */

interface Reply {
  success: boolean
  error?: string
  colleagues?: Colleague[]
}

async function call(init: RequestInit): Promise<Reply> {
  const response = await fetch('/api/auth/impersonate', init)
  const data = (await response.json()) as Reply
  return response.ok && data.success
    ? data
    : { success: false, error: data.error ?? IMPERSONATION_LABELS.notPermitted }
}

export async function startView(userId: string): Promise<string | null> {
  try {
    const reply = await call({
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    })
    return reply.success ? null : (reply.error ?? IMPERSONATION_LABELS.notPermitted)
  } catch {
    return IMPERSONATION_LABELS.notPermitted
  }
}

export async function endView(): Promise<string | null> {
  try {
    const reply = await call({ method: 'DELETE' })
    return reply.success ? null : (reply.error ?? IMPERSONATION_LABELS.notPermitted)
  } catch {
    return IMPERSONATION_LABELS.notPermitted
  }
}

export async function loadColleagues(): Promise<Colleague[] | null> {
  try {
    const reply = await call({ method: 'GET' })
    return reply.success ? (reply.colleagues ?? []) : null
  } catch {
    return null
  }
}
