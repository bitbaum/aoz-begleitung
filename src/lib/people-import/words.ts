/**
 * The words lists use, in the languages lists come in. Compared with, never
 * shown: they stay as they are whatever language the team works in
 * (LEFT_IN_GERMAN in scripts/staff-language/texts.cjs).
 */
import type { CareRoleId } from '@/lib/config/care'
import type { ColumnField } from './columns'

export const HEADINGS: Partial<Record<ColumnField, readonly string[]>> = {
  code: ['Code', 'ID', 'Nummer', 'Nr', 'Klientennummer', 'Dossiernummer', 'Fallnummer', 'Number'],
  name: ['Name', 'Vor- und Nachname', 'Name Vorname', 'Vollständiger Name', 'Full name', 'Person'],
  firstName: ['Vorname', 'Rufname', 'First name', 'Given name', 'Prénom', 'displayName'],
  lastName: ['Nachname', 'Familienname', 'Last name', 'Surname', 'Family name', 'Nom'],
  email: ['E-Mail', 'E-Mail-Adresse', 'Mail', 'Email address', 'Courriel'],
  languages: ['Sprachen', 'Sprache', 'Muttersprache', 'Languages', 'Language', 'Langue', 'Langues'],
  ageRange: ['Altersgruppe', 'Alter', 'Age', 'Age group', 'Âge', 'Groupe d’âge', 'ageRange'],
  birth: [
    'Geburtsdatum',
    'Geburtstag',
    'Jahrgang',
    'Geb',
    'Date of birth',
    'Birthday',
    'Naissance',
    'Date de naissance',
  ],
  gender: ['Geschlecht', 'Gender', 'Sex', 'Sexe', 'Genre', 'Anrede'],
  familyStatus: ['Familienstatus', 'Family status', 'Situation familiale'],
}

export const CONTACT_HEADINGS: Record<CareRoleId, readonly string[]> = {
  HOUSING: [
    'Betreuung',
    'Betreuer',
    'Betreuerin',
    'Bezugsperson',
    'Wohnbegleitung',
    'Contact person',
  ],
  SOCIAL: [
    'Sozialarbeit',
    'Sozialarbeiter',
    'Sozialarbeiterin',
    'Fallführung',
    'Case manager',
    'Social worker',
  ],
  JOB: ['Jobcoach', 'Jobcoaching', 'Arbeitsintegration', 'Job coach'],
  VOLUNTEERING: ['Freiwilligenarbeit', 'Freiwilligenkoordination', 'Volunteering'],
}

/** Words lists use for a value beside our own label for it. */
export const VALUE_WORDS: Record<string, Record<string, string>> = {
  gender: {
    m: 'MALE',
    maennlich: 'MALE',
    mann: 'MALE',
    herr: 'MALE',
    male: 'MALE',
    homme: 'MALE',
    w: 'FEMALE',
    weiblich: 'FEMALE',
    f: 'FEMALE',
    frau: 'FEMALE',
    female: 'FEMALE',
    femme: 'FEMALE',
  },
  familyStatus: {
    alleinstehend: 'SINGLE',
    paar: 'COUPLE',
    familiemitkindern: 'FAMILY_WITH_CHILDREN',
    alleinerziehend: 'SINGLE_PARENT',
  },
  languages: {
    deutsch: 'DE',
    englisch: 'EN',
    franzoesisch: 'FR',
    arabisch: 'AR',
    farsi: 'FA',
    tuerkisch: 'TR',
    tigrinya: 'TI',
    ukrainisch: 'UK',
    russisch: 'RU',
    paschtu: 'PS',
    german: 'DE',
    allemand: 'DE',
    english: 'EN',
    anglais: 'EN',
    french: 'FR',
    francais: 'FR',
    arabic: 'AR',
    arabe: 'AR',
    dari: 'FA',
    persisch: 'FA',
    persian: 'FA',
    turkish: 'TR',
    turc: 'TR',
    ukrainian: 'UK',
    russian: 'RU',
    russe: 'RU',
    pashto: 'PS',
  },
}
