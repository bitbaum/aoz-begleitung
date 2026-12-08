/**
 * Who may see what of a client's career — pure, so every rule is a test.
 *
 * Three things, three answers:
 *
 *  - The SUPPORT LEVEL: `career:read`. It is the client's instruction to their
 *    coaches about how to help, so it is shown whatever the consent setting —
 *    and the portal says so next to the switch.
 *  - The PROFILE (goals, languages, experience…): `career:read` AND the
 *    client's consent.
 *  - The client's own CV FILES and a generated CV: `documents:read` AND the
 *    client's consent. A CV is the client's own document.
 *
 * No profile at all means consent was never withdrawn (the default is on),
 * but there is also nothing to show — callers check content separately.
 */

import { hasPermission, type StaffCapabilities } from '@/lib/auth/role-policy'

export interface CareerConsent {
  shareWithCoaches: boolean
}

export interface StaffCareerAccess {
  supportLevel: boolean
  profile: boolean
  cvFiles: boolean
}

/** The consent of a client who has no profile row: the default, on. */
export const DEFAULT_CONSENT: CareerConsent = { shareWithCoaches: true }

export function staffCareerAccess(
  subject: StaffCapabilities,
  consent: CareerConsent | null,
): StaffCareerAccess {
  const shared = (consent ?? DEFAULT_CONSENT).shareWithCoaches
  const careerRead = hasPermission(subject, 'career:read')
  return {
    supportLevel: careerRead,
    profile: careerRead && shared,
    cvFiles: hasPermission(subject, 'documents:read') && shared,
  }
}

/**
 * May staff see this document, given the client's consent?
 *
 * Only a CV the CLIENT uploaded is theirs to withhold. A certificate or
 * reference staff filed, or a CV staff uploaded with the client, is part of
 * the case file and stays governed by `documents:read` alone.
 */
export function documentVisibleToStaff(
  document: { category: string; uploadedByKind: 'RESIDENT' | 'STAFF' },
  consent: CareerConsent | null,
): boolean {
  if (document.category !== 'CV' || document.uploadedByKind !== 'RESIDENT') return true
  return (consent ?? DEFAULT_CONSENT).shareWithCoaches
}

/** A client may remove a document only if they uploaded it themselves. */
export function clientMayDeleteDocument(
  document: { residentId: string; uploadedByKind: 'RESIDENT' | 'STAFF' },
  residentId: string,
): boolean {
  return document.residentId === residentId && document.uploadedByKind === 'RESIDENT'
}
