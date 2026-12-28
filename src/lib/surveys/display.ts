/**
 * The title and intro a CLIENT sees, in their language where that is possible.
 *
 * Staff may edit a survey's title and intro, in German. The template carries
 * hand-translated versions of its own wording. So: while the staff text is
 * still the template's German, the client gets the template's translation;
 * once staff have written their own words, the client gets those words —
 * marked German (`lang="de"`), so a screen reader and an RTL layout treat
 * them as what they are rather than as broken Arabic.
 *
 * Never machine-translated on the way: staff wording is rendered as written.
 */

import { STAFF_LANGUAGE } from '@/lib/config/staff-language'
import { localeOf, localize, type LocalizedText } from './questions'
import { surveyTemplate } from '@/lib/config/survey-templates'

export interface DisplayText {
  text: string
  /** 'de' when the text is staff-written German shown inside another locale. */
  lang: string
}

export function textForClient(
  staffText: string | null,
  templateText: LocalizedText | undefined,
  locale: string,
): DisplayText | null {
  const own = staffText?.trim() ?? ''
  // Blank means staff removed it — show nothing rather than resurrect it.
  if (own === '') return null
  if (templateText && Object.values(templateText).some((text) => text.trim() === own)) {
    return { text: localize(templateText, locale), lang: localeOf(templateText, locale) }
  }
  return { text: own, lang: STAFF_LANGUAGE }
}

export function surveyTextsForClient(
  survey: { templateId: string; title: string; intro: string | null },
  locale: string,
): { title: DisplayText; intro: DisplayText | null } {
  const template = surveyTemplate(survey.templateId)
  return {
    title: textForClient(survey.title, template?.title, locale) ?? {
      text: survey.title,
      lang: STAFF_LANGUAGE,
    },
    intro: textForClient(survey.intro, template?.intro, locale),
  }
}
