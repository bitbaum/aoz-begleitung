/**
 * The public tandem registration — validation and its rate limit (B15).
 *
 * The page is anonymous, so it is throttled per client IP through limitkit,
 * keyed on the LAST X-Forwarded-For hop (`getClientIp`), never the first:
 * everything left of Caddy's own entry is a string the caller typed.
 *
 * Minimum data: name, email, optional phone, languages, offers, availability,
 * area, and the code-of-conduct consent. Nothing about health, origin or
 * religion is asked.
 */

import { MemoryStore, slidingWindow } from 'limitkit'
import { z } from 'zod'
import { isCommunityLanguage } from '@/lib/config/directory'
import { TANDEM_AVAILABILITY, TANDEM_OFFERS } from '@/lib/config/tandem'

/** Five registrations per IP per hour is generous for a family, tight for a script. */
export const REGISTRATION_LIMIT = { limit: 5, windowMs: 60 * 60 * 1000 } as const

const store = new MemoryStore()
const limiter = slidingWindow(REGISTRATION_LIMIT, store)

/** Consumes one attempt. Call with `getClientIp(headers)`. */
export function allowRegistration(ip: string): boolean {
  return limiter.check(`tandem-register:${ip}`).allowed
}

const name = z.string().trim().min(1).max(80)

export const registrationSchema = z.object({
  firstName: name,
  lastName: name,
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email())
    .refine((value) => value.length <= 160),
  phone: z
    .string()
    .trim()
    .max(40)
    .optional()
    .transform((value) => (value ? value : null)),
  languages: z
    .array(z.string())
    .transform((values) => Array.from(new Set(values.filter(isCommunityLanguage))))
    .refine((values) => values.length > 0),
  offers: z.array(z.enum(TANDEM_OFFERS)).min(1),
  offerDetail: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((value) => (value ? value : null)),
  availability: z.array(z.enum(TANDEM_AVAILABILITY)).min(1),
  area: z
    .string()
    .trim()
    .max(80)
    .optional()
    .transform((value) => (value ? value : null)),
  codeOfConduct: z.literal('on'),
  /** Honeypot: a field people never see. Filled = a bot. */
  website: z.string().max(0).optional(),
})

export type RegistrationInput = z.output<typeof registrationSchema>

export function parseRegistration(formData: FormData) {
  return registrationSchema.safeParse({
    firstName: formData.get('firstName')?.toString() ?? '',
    lastName: formData.get('lastName')?.toString() ?? '',
    email: formData.get('email')?.toString() ?? '',
    phone: formData.get('phone')?.toString() || undefined,
    languages: formData.getAll('languages').map(String),
    offers: formData.getAll('offers').map(String),
    offerDetail: formData.get('offerDetail')?.toString() || undefined,
    availability: formData.getAll('availability').map(String),
    area: formData.get('area')?.toString() || undefined,
    codeOfConduct: formData.get('codeOfConduct')?.toString(),
    website: formData.get('website')?.toString() || undefined,
  })
}

/** The client's tandem request, same vocabulary as the volunteer's offer. */
export const tandemRequestSchema = z.object({
  shownName: z.string().trim().min(1).max(40),
  wants: z.array(z.enum(TANDEM_OFFERS)).min(1),
  languages: z
    .array(z.string())
    .transform((values) => Array.from(new Set(values.filter(isCommunityLanguage))))
    .refine((values) => values.length > 0),
  availability: z.array(z.enum(TANDEM_AVAILABILITY)).min(1),
  area: z
    .string()
    .trim()
    .max(80)
    .optional()
    .transform((value) => (value ? value : null)),
  note: z
    .string()
    .trim()
    .max(300)
    .optional()
    .transform((value) => (value ? value : null)),
})

export function parseTandemRequest(formData: FormData) {
  return tandemRequestSchema.safeParse({
    shownName: formData.get('shownName')?.toString() ?? '',
    wants: formData.getAll('wants').map(String),
    languages: formData.getAll('languages').map(String),
    availability: formData.getAll('availability').map(String),
    area: formData.get('area')?.toString() || undefined,
    note: formData.get('note')?.toString() || undefined,
  })
}
