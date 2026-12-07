/**
 * Peer helpers (PRODUCT-STRATEGY §3.14, B14) — NOT a new engine.
 *
 * A client who is confident with the portal helps others learn it. That is a
 * volunteering place like any other: staff create a listing of kind
 * VOLUNTEERING on /opportunities?board=volunteering, clients apply through the
 * normal «Ich habe Interesse», and the place lands on the helper's learning
 * record like any volunteering. So the most able clients become a resource,
 * with a record, instead of an exception.
 *
 * This is the example text staff can copy into such a listing. It is config,
 * not seeded data: no listing exists until a person creates it.
 */
export const PEER_HELPER_LISTING_EXAMPLE = {
  kind: 'VOLUNTEERING',
  title: 'Portal-Begleiter*in: anderen das Portal zeigen',
  description:
    'Sie kennen das Portal gut? Zeigen Sie neuen Bewohner*innen in Ihrer Sprache, wie man eine Nachricht schreibt, etwas meldet oder einen Einsatzplatz findet. Etwa eine Stunde pro Woche, im Haus oder im Treffpunkt.',
} as const
