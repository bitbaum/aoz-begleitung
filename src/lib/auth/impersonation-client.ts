import { IMPERSONATION_LABELS } from './impersonation'

/**
 * Browser-side calls to /api/auth/impersonate, shared by the view switcher,
 * the banner and the team roster so the three never drift. Each returns an
 * error sentence, or null after it has hard-navigated: every server component
 * on the page was rendered for the old identity.
 */

function reloadAs(path: string) {
  window.location.assign(path)
}

export async function startView(userId: string): Promise<string | null> {
  try {
    const response = await fetch('/api/auth/impersonate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    })
    if (!response.ok) {
      const reply = (await response.json()) as { error?: string }
      return reply.error ?? IMPERSONATION_LABELS.notPermitted
    }
    reloadAs('/')
    return null
  } catch {
    return IMPERSONATION_LABELS.notPermitted
  }
}

/**
 * Leave the view and go to one's own account. When that sign-in has ended in
 * the meantime there is nothing to go back to: the sign-in page, not an error.
 */
export async function endView(): Promise<string | null> {
  try {
    const response = await fetch('/api/auth/impersonate', { method: 'DELETE' })
    if (!response.ok && response.status !== 401) return IMPERSONATION_LABELS.notPermitted
    reloadAs(response.ok ? '/' : '/login')
    return null
  } catch {
    return IMPERSONATION_LABELS.notPermitted
  }
}
