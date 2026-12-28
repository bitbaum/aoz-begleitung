'use client'

import { STAFF_INTL } from '@/lib/config/staff-language'
import { DateInput as SharedDateInput, type DateInputProps } from '@bitbaum/whenkit/react'

/** Whenkit's own words cover de, en, fr, it and es; these are the portal's other languages. */
const EMPTY: Record<string, readonly [date: string, dateAndTime: string]> = {
  uk: ['Виберіть дату', 'Виберіть дату й час'],
  ru: ['Выберите дату', 'Выберите дату и время'],
  ar: ['اختر التاريخ', 'اختر التاريخ والوقت'],
  fa: ['تاریخ را انتخاب کنید', 'تاریخ و ساعت را انتخاب کنید'],
  ti: ['ዕለት ምረጹ', 'ዕለትን ሰዓትን ምረጹ'],
  tr: ['Tarih seçin', 'Tarih ve saat seçin'],
  sq: ['Zgjidhni datën', 'Zgjidhni datën dhe orën'],
  so: ['Dooro taariikhda', 'Dooro taariikhda iyo saacadda'],
}

/** Keep the server render German as well as hydration; portal callers pass the reader's locale. */
export function DateInput({ locale = STAFF_INTL, type = 'date', ...props }: DateInputProps) {
  const words = EMPTY[locale.split('-')[0]]
  return (
    <SharedDateInput
      locale={locale}
      type={type}
      placeholder={words?.[type === 'datetime-local' ? 1 : 0]}
      {...props}
    />
  )
}
