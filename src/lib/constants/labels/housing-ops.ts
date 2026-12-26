/**
 * Staff and inspector copy for housing operations — German, the staff
 * convention. Residents never see these: their notice and checklist read from
 * the dictionaries (`housing.inspection.*`, `housing.moveIn.*`).
 */

import { BRAND } from '@/lib/config/brand'

export const INSPECTION_LABELS = {
  pageTitle: 'Inspektionen',
  pageDesc:
    'Abnahmen nach Auszug, Übergaben und periodische Kontrollen. Ein Auszug eröffnet seine Abnahme selbst.',
  mineTitle: 'Meine Inspektionen',
  mineDesc:
    'Die Termine, die Ihnen zugewiesen sind. Öffnen Sie einen Termin, um die Checkliste auszufüllen.',
  mineEmpty: 'Zurzeit ist Ihnen keine Inspektion zugewiesen.',
  queueToSchedule: 'Zu planen',
  queueScheduled: 'Geplant',
  queueDone: 'Kürzlich erledigt',
  doneHint: 'Die letzten 20',
  dueMore: (count: number) => `Weitere ${count} fällige`,
  doneMore: (n: number) => (n === 1 ? '1 weitere' : `${n} weitere`),
  queueEmpty: 'Nichts in dieser Liste.',
  dueTitle: 'Fällige periodische Kontrollen',
  dueDesc:
    'Berechnet aus der letzten erledigten Kontrolle und dem Intervall. Die Intervalle legt der Betrieb fest.',
  dueEmpty: 'Keine periodische Kontrolle ist in den nächsten Wochen fällig.',
  dueNever: 'noch nie',
  dueOverdue: 'überfällig',
  dueOn: 'fällig am',
  dueLast: 'zuletzt',
  createForDue: 'Inspektion eröffnen',
  newTitle: 'Neue Inspektion',
  newUnit: 'Unterkunft',
  newSpot: 'Zimmer / Platz (optional)',
  newSpotWhole: 'Ganze Unterkunft',
  newKind: 'Art',
  newSubmit: 'Eröffnen',
  inspectorsTitle: 'Inspektor*innen',
  inspectorsDesc:
    'Externe Fachleute erhalten einen eigenen Zugang. Sie sehen nur die Inspektionen, die ihnen zugewiesen sind, und die Adresse der Wohnung — keine Bewohner*innen.',
  inspectorName: 'Name',
  inspectorEmail: 'E-Mail',
  inspectorSubmit: 'Erfassen und Link senden',
  inspectorNone: 'Noch keine Inspektor*innen erfasst.',
  colUnit: 'Unterkunft',
  colWhen: 'Termin',
  colInspector: 'Inspektor*in',
  colStatus: 'Status',
  unscheduled: 'noch kein Termin',
  nobody: '—',
  room: 'Zimmer',
  back: 'Inspektionen',
  backMine: 'Meine Inspektionen',
  scheduleTitle: 'Termin planen',
  rescheduleTitle: 'Termin verschieben',
  scheduleHint:
    'Beim Speichern erhält die Inspektor*in eine E-Mail mit dem Link, und alle Bewohner*innen der Wohnung sehen im Portal, wer wann und weshalb kommt.',
  scheduleInspector: 'Inspektor*in',
  schedulePick: 'Bitte wählen',
  scheduleFrom: 'Von',
  scheduleUntil: 'Bis',
  scheduleSubmit: 'Termin speichern',
  scheduleNoInspector:
    'Es ist noch keine Inspektor*in erfasst. Erfassen Sie zuerst eine unter «Inspektor*innen».',
  saving: 'Wird gespeichert…',
  cancelTitle: 'Absagen',
  cancelReason: 'Grund (optional)',
  cancelSubmit: 'Inspektion absagen',
  notified: `${BRAND.clientTermPlural} in der Wohnung informiert am`,
  resultsTitle: 'Ergebnis',
  summary: 'Bemerkung der Inspektor*in',
  findingsTitle: 'Befunde',
  findingsNone: 'Keine Befunde.',
  findingRepair: 'Reparatur',
  findingRepairOpen: 'Wartungsauftrag öffnen',
  fillTitle: 'Checkliste',
  fillTextHint: 'Optional',
  findingsHint:
    'Halten Sie fest, was Ihnen auffällt. Was repariert werden muss, wird beim Absenden automatisch als Wartungsauftrag gemeldet.',
  findingAdd: 'Befund hinzufügen',
  findingRemove: 'Entfernen',
  findingDescription: 'Was ist Ihnen aufgefallen?',
  findingLocation: 'Wo (z. B. Küche, Zimmer 2)',
  findingCategory: 'Bereich',
  findingNeedsRepair: 'Muss repariert werden',
  summaryLabel: 'Abschliessende Bemerkung (optional)',
  submit: 'Inspektion abschliessen',
  cancelled: 'Diese Inspektion wurde abgesagt.',
} as const

export const MOVE_IN_LABELS = {
  pageTitle: 'Einzüge',
  pageDesc:
    'Jede neue Platzierung bringt ihre Einzugs-Checkliste mit. Sie bleibt hier, bis alles erledigt ist oder der Einzug länger zurückliegt.',
  empty: 'Keine Einzüge in den letzten Wochen.',
  since: 'eingezogen am',
  done: 'erledigt',
  tick: 'Erledigt',
  untick: 'Zurücksetzen',
  complete: 'Alles erledigt',
} as const

export const COMPLETE_TRANSFER_LABELS = {
  pageTitle: 'Umzug durchführen',
  pageDesc:
    'Wählen Sie, wer umzieht und wohin. Der alte Platz wird frei, und für das Zimmer wird automatisch eine Abnahme eröffnet.',
  request: 'Anfrage',
  movers: 'Wer zieht um?',
  moversHint: 'Ziehen mehrere Personen gemeinsam um (z. B. ein Paar), wählen Sie alle aus.',
  spotAuto: 'Nächster freier Platz',
  target: 'Wohin?',
  targetExisting: 'Bestehende Unterkunft',
  targetNew: 'Neue Unterkunft erfassen',
  targetPick: 'Bitte wählen',
  freeSpots: 'freie Plätze',
  newCode: 'Code',
  newAddress: 'Adresse',
  newRooms: 'Zimmer',
  newHint: 'Die übrigen Angaben ergänzen Sie danach auf der Seite der Unterkunft.',
  reason: 'Grund',
  notes: 'Notiz (optional)',
  submit: 'Umzug durchführen',
  open: 'Umzug durchführen',
  fromPlacement: 'Gemeinsam umziehen oder in eine neue Unterkunft',
  cancel: 'Anfrage zurückziehen',
  cancelled: 'Anfrage zurückgezogen',
  notApproved: 'Nur eine genehmigte Anfrage kann umgesetzt werden.',
  noPlacement: 'Diese Person hat keine aktive Platzierung.',
} as const

/** «Umzug nicht abgeschlossen» — a move started and never finished. */
export const UNFINISHED_MOVE_LABELS = {
  title: 'Umzug nicht abgeschlossen',
  desc: 'Diese Personen sind ausgezogen, aber nirgends eingezogen. Neuen Platz wählen und den Umzug abschliessen.',
  tileDesc: 'Ausgezogen, aber noch nirgends eingezogen',
  from: 'zuletzt',
  since: 'seit',
  finish: 'Umzug abschliessen',
  heroTitle: (n: number) =>
    n === 1 ? '1 Umzug nicht abgeschlossen' : `${n} Umzüge nicht abgeschlossen`,
  heroDesc: 'wartet auf einen neuen Platz',
  pageDesc:
    'Diese Person ist ausgezogen, aber noch nirgends eingezogen. Wählen Sie den neuen Platz; für das verlassene Zimmer wird eine Abnahme eröffnet, falls noch keine offen ist.',
  notUnfinished: 'Diese Person hat keine aktive Platzierung und keinen offenen Umzug.',
} as const

/** «Lebt zusammen mit / zieht zusammen mit» — people who move together. */
export const RESIDENT_LINK_LABELS = {
  title: 'Lebt / zieht zusammen mit',
  desc: 'Wer zusammen wohnt, wird beim Matching und beim Umzug gemeinsam berücksichtigt.',
  empty: 'Keine Verbindung erfasst.',
  kinds: { PARTNER: 'Partner*in', FAMILY: 'Familienmitglied' } as Record<string, string>,
  livesIn: 'wohnt in',
  notHoused: 'noch ohne Platz',
  livesElsewhere: (unitCode: string) => `wohnt in ${unitCode}`,
  add: 'Verbindung hinzufügen',
  person: 'Person',
  kind: 'Art',
  pick: 'Bitte wählen',
  remove: 'Entfernen',
  intakeLabel: 'Zieht zusammen mit (optional)',
  intakeHint: 'Partner*in oder Familienmitglied, die/das bereits erfasst ist.',
  intakeNone: 'Niemand',
  errors: {
    self: 'Eine Person kann nicht mit sich selbst verbunden werden.',
    kind: 'Bitte eine Art der Verbindung wählen.',
    world: `${BRAND.clientTerm} nicht gefunden.`,
    duplicate: 'Diese Verbindung ist bereits erfasst.',
    invalid: 'Die Angaben sind unvollständig.',
  },
} as const
