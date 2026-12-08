# Handoff — F4 portal stream (work in progress)

created_date: 2026-12-08
last_modified_date: 2026-12-08
last_modified_summary: First WIP state — navigation by life area started, nothing else built yet.

Branch `feat/aoz-f4-portal`, based on `feat/aoz-polish` @ `1eb1477a`.
The overall handoff is `docs/HANDOFF.md` on `feat/aoz-polish`; this file
covers only this stream. Public repo: roles, never names.

## State: WORK IN PROGRESS — tests are red on purpose until step 1 is finished

The WIP commit contains part of step 1 (uncommitted work of an agent that was
cut off), untested: tsc and tests not run.

- `src/lib/config/navigation.ts`, portal section rewritten by life area. Group
  order and contents:
  - living = Zuhause: apartment first (tab 2, "Zuhause"), roommates, chores,
    expenses (flag), rules, housing (onlyUnplaced), transfer.
  - health = Gesundheit & Recht (new): `/portal/unterlagen`, directory.
  - integration = Arbeit & Lernen: opportunities (tab 3), learning, career.
  - community = Freizeit & Leute: `/portal/agenda` (new page, not yet
    built), marketplace, tandem, decisions (flag).
  - concerns = Anliegen: report (tab 4, with hint), reports, complaints (with
    hint).
  - team = Mein Team (new): `/portal/team` (new page, not yet built),
    messages.
  - account.
- Also in `navigation.ts`:
  - Removed (unused): `aozTab`, `primary`, `AOZ_PRIMARY_HREFS`,
    `portalPrimaryItems`.
  - One tab set for every brand: Übersicht, Zuhause, Einsatzplätze, Melden,
    plus Mehr.
  - New fields `hint` and `tabShowsGroup`; new helper `portalGroupOf()`.
  - `PORTAL_NAV_HIDDEN_ROUTES` = `/portal/events`, `/portal/activities`.
- `src/lib/utils/portal-nav.ts`: `portalTabMessageKey`, `isPortalTabActive`,
  `portalNavHintKey`.
- `PortalTabBar.tsx` and `PortalSidebar.tsx` render the group label on the
  tab and the one-line hint in the sidebar.
- All 11 dictionaries, block `// F4 portal`:
  - renamed: Meine Wohnung, Mitbewohner*innen, Haushaltsaufgaben, Gemeinsame
    Ausgaben, Hausregeln, Umzug beantragen, Etwas melden, Beschwerde an AOZ;
  - new: `nav.agenda`, `nav.team` («Meine Ansprechpersonen»), `navGroup.*`,
    `navHint.report`, `navHint.complaints`.

Known red until the next step:
- `portal-nav-reachable`: the `/portal/agenda` and `/portal/team` pages do
  not exist yet, and the old tab assertions need updating.
- The portal-nav tests are not yet updated to the new groups.
- `/portal/apartment` and `/portal/roommates` are still redirects.

## Next steps, in order

1. Finish navigation:
   - Build `/portal/agenda` and `/portal/team`.
   - Turn `/portal/apartment` and `/portal/roommates` into real pages.
   - Make `/portal/events` and `/portal/activities` redirect to the agenda
     with the right facet.
   - Update the portal-nav tests; run tsc and the nav tests.
2. «Wer hilft» per life area: one config mapping groups to CareAssignment
   roles (living→HOUSING plus the unit's LIEGENSCHAFTEN via StaffUnit;
   health→HOUSING plus SOCIAL; integration→JOB plus VOLUNTEERING;
   community→VOLUNTEERING; concerns→HOUSING), shown with a one-tap message.
   Messaging is one thread per resident (`MessageThread_residentId_key`), so
   a person cannot be preselected: add an `initialBody` prop to
   `MessageThreadView` and prefill «An <Name>: ».
3. Gesundheit & Recht. `/portal/unterlagen` already holds insurance, health
   contacts and permit dates (`ClientFactsBoard`, `lib/actions/client-facts.ts`,
   `client-facts/queue.ts`, `client-facts/dossier.ts`).
   - Add the client-kept `ClientLegalContact` table: name, organisation,
     role, phone/email, note, review status. It must follow every path
     `clientHealthContact` takes.
   - Add it to `FACT_TABLES` in
     `src/lib/client-facts/__tests__/never-an-input-to-a-decision.test.ts`.
   - Never store case details.
4. Agenda: HouseEvent (in my house) and published Activity (in Zurich) in one
   chronological list. Use a FilterBar facet «Im Haus / In Zürich / Alle»
   plus the existing activity filters. RSVP for house events; «Ich komme /
   Interesse» for activities.
5. Profiles:
   - apartment (name, address, rooms, residents → profiles, rules, chores,
     expenses, next announced visit);
   - housemate, extending the minimal `/portal/roommates/[id]` from f3;
   - staff (User `bio`, `languages`, `reachability`, editable on their own
     `/konto`).

   Visibility: `ProfileForm` already has the control; relabel it Niemand /
   Meine Mitbewohner*innen / Alle in meiner Unterkunft. Add a
   `sharesBuilding` check (same `buildingCode`) to `canSeeProfile` for
   residents, which narrows who can see, the safe direction. Names link
   through the shared PersonLink.
6. Freizeit sources and KulturLegi:
   - config plus a staff page;
   - «Mehr entdecken» cards in the reader's language;
   - a prominent KulturLegi card;
   - optionally the sources as DirectoryEntry rows.
7. Matching and weekly digest:
   - a pure engine in `src/lib/match/` (weighted factors, unknown never
     penalised, reasons on every result; no DB or Next imports);
   - an activity/event adapter;
   - a resident `interests text[]` field;
   - «Für Sie passend, weil …»;
   - a weekly e-mail via `deliverPersonal` with a new `freizeit` list in
     `NOTIFICATION_LISTS`, on `isDigestDay` and `reminderLocale`, in the
     existing cron route;
   - max 5 items, never empty, never to simulated people.
8. Staff can recommend an activity to a resident: an `ActivityRecommendation`
   table, shown as «Empfohlen von <Name>».
9. The «AI where it pays» section in `docs/PRODUCT-STRATEGY.md`, plus
   backlog rows.

Planned schema (all additive; do not generate a migration here — the
integrator generates one after merging into `feat/aoz-polish`):
- User: `bio`, `languages text[]`, `reachability`
- Resident: `interests text[]`
- CareerProfile: `shareWithHousemates`
- Activity: `sourceId`, `externalId` (unique pair), `audiences text[]`
- New tables: `ClientLegalContact`, `ActivityRecommendation`,
  `ActivityInterest`, and a per-source auto-publish setting

## Feed research (checked against the live sites, 2026-12-08)

None of the 11 sources on the AOZ Freizeit page publishes an official feed of
dated events, so build NO import adapters for now. Staff, or residents via
«suggest an activity», paste a link and the user-invoked AI fill drafts the
activity.

| Source | Finding |
|---|---|
| Localcities | HTML only |
| Stadt Zürich sport | Static HTML; the zuerich.com open-data API blocks automated clients (not verified) |
| PBZ | Unadvertised RSS `pbz.ch/feed/?post_type=event`, but without event dates |
| GZ | `/wp-json/gz/v1/angebote` needs an API key: ask GZ |
| Zürich unbezahlbar | No feed |
| Deutschkurs-Datenbank | POST search. The open-data GeoJSON lists subsidised venues (CC0, `poi_id`), not dated events |
| Sportamt kids | Static HTML |
| OJA | Programmes are PDFs |
| MAPS Agenda | `/api/events` returns 403 and robots.txt returns 500, so treat it as disallowed. It is AOZ's own product: ask AOZ for access |
| KulturLegi | Only an internal, undocumented JSON for all of Switzerland, with no region field |
| AOZ Tandem | Calendly, no feed |

Worth asking the owner to request: GZ API key; MAPS Agenda access (AOZ).

## Rules

Same as `docs/HANDOFF.md` §5 on `feat/aoz-polish`. In particular:
- All 11 locales must be complete, or the language stops being offered
  (`i18n.test.ts`).
- uk and ru may contain no Latin letters; exceptions go in `IDENTIFIER_KEYS`
  in `script.test.ts`.
