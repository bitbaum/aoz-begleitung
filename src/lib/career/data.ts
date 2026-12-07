import { and, desc, eq } from 'drizzle-orm'
import { careerProfile, db, residentDocument, residentPhoto } from '@/lib/db'
import {
  CareerProfileInputSchema,
  readCareerProfile,
  type CareerProfile,
  type CareerProfileInput,
} from '@/lib/config/career'
import type { CareerConsent } from './access'

/**
 * Reading and writing the career profile. No permission checks here: the
 * portal routes establish that the caller IS the client, the staff surfaces
 * check `staffCareerAccess` — this module only moves rows.
 */

export interface StoredCareerProfile {
  profile: CareerProfile
  /** False when the client has never saved one; the profile is then empty. */
  exists: boolean
  updatedAt: Date | null
}

export async function loadCareerProfile(residentId: string): Promise<StoredCareerProfile> {
  const row = await db.query.careerProfile.findFirst({
    where: eq(careerProfile.residentId, residentId),
  })
  return {
    profile: readCareerProfile(row ?? null),
    exists: Boolean(row),
    updatedAt: row?.updatedAt ?? null,
  }
}

/** The consent setting alone, for routes that only need to know whether to show a file. */
export async function loadCareerConsent(residentId: string): Promise<CareerConsent | null> {
  const row = await db.query.careerProfile.findFirst({
    where: eq(careerProfile.residentId, residentId),
    columns: { shareWithCoaches: true },
  })
  return row ?? null
}

/** Insert or replace the whole profile. The input is parsed here, so no caller can skip it. */
export async function saveCareerProfile(
  residentId: string,
  input: CareerProfileInput,
): Promise<CareerProfile> {
  const profile = CareerProfileInputSchema.parse(input)
  const values = { ...profile, residentId, updatedAt: new Date() }
  await db
    .insert(careerProfile)
    .values(values)
    .onConflictDoUpdate({ target: careerProfile.residentId, set: values })
  return profile
}

export interface CvFileSummary {
  id: string
  title: string
  fileName: string
  mimeType: string
  sizeBytes: number
  createdAt: Date
  uploadedByKind: 'RESIDENT' | 'STAFF'
}

/** The CV-category documents on a client's file, newest first. Never the bytes. */
export async function listCvFiles(residentId: string): Promise<CvFileSummary[]> {
  return db.query.residentDocument.findMany({
    where: and(eq(residentDocument.residentId, residentId), eq(residentDocument.category, 'CV')),
    columns: {
      id: true,
      title: true,
      fileName: true,
      mimeType: true,
      sizeBytes: true,
      createdAt: true,
      uploadedByKind: true,
    },
    orderBy: [desc(residentDocument.createdAt)],
  })
}

/** The profile photo, when the client chose to put it on the CV and it is a format a CV can embed. */
export async function loadCvPhoto(
  residentId: string,
): Promise<{ data: Buffer; format: 'jpg' | 'png' } | null> {
  const photo = await db.query.residentPhoto.findFirst({
    where: eq(residentPhoto.residentId, residentId),
    columns: { data: true, mimeType: true },
  })
  if (!photo) return null
  if (photo.mimeType === 'image/jpeg') return { data: Buffer.from(photo.data), format: 'jpg' }
  if (photo.mimeType === 'image/png') return { data: Buffer.from(photo.data), format: 'png' }
  // WebP cannot be embedded in either format. The portal resizes to JPEG,
  // so this is an old upload; the CV goes out without a photo rather than broken.
  return null
}
