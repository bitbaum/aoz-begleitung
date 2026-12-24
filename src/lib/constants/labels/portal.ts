/**
 * The few portal words staff-side code needs in German. Everything a client
 * reads comes from the dictionaries in `lib/i18n`.
 */
export const PORTAL_LABELS = {
  report: {
    locations: [
      { value: 'room', label: 'Mein Zimmer' },
      { value: 'bathroom', label: 'Badezimmer' },
      { value: 'kitchen', label: 'Küche' },
      { value: 'common', label: 'Gemeinschaftsraum' },
      { value: 'entrance', label: 'Eingang / Flur' },
      { value: 'other', label: 'Anderer Ort' },
    ],
  },
} as const
