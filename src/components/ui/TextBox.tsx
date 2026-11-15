'use client'

import type { ComponentProps } from 'react'
import { DictationField } from '@bitbaum/chatkit/react'

/**
 * Every box in this app where a person types prose: staff notes, resident
 * reports, complaints, descriptions. It is chatkit's `DictationField`, so the
 * behaviour (16px text, growing area, label/hint/error wiring, native form
 * posts via `name` + `defaultValue`, react-hook-form, controlled use) belongs
 * to the package, not to each form. Pass `label` and `hint` here; never wrap
 * it in a `<label>`.
 *
 * Voice is OFF here, for every field, on purpose. Speech is sent to a
 * transcription vendor, and everything typed in this app is personal data
 * about refugees (social-work notes, complaints, incidents, care
 * appointments). docs/AOZ-OFFERTE.md §5a/§5b: AI help is off by default in the
 * pilot and only an AOZ-approved model (Swiss hosting or a vendor under an
 * AVV, no storage, no training) may receive real data; no speech vendor is
 * approved or listed in /ki-datenschutz. When AOZ approves one, give this
 * component `voice={{ transcribeUrl }}` pointing at that route, add the vendor
 * to /ki-datenschutz and the subprocessor table, and only then.
 */
export type TextBoxProps = Omit<ComponentProps<typeof DictationField>, 'voice'>

export function TextBox(props: TextBoxProps) {
  return <DictationField {...props} voice={false} />
}
